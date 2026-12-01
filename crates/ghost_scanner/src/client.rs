//! Communication with the Ghost Anticheat server.

use std::{thread, time::Duration};

use anyhow::{Context, bail};
use ghost_core::signatures::Database;
use reqwest::{
    StatusCode,
    blocking::{self, RequestBuilder, Response},
    header::CONTENT_TYPE,
};
use serde::{Deserialize, Serialize};

const VERSION: &str = env!("CARGO_PKG_VERSION");
const USER_AGENT: &str = concat!("GhostAnticheat/", env!("CARGO_PKG_VERSION"));
/// `GHOST_SERVER` selects another server at compile time for development.
const SERVER: &str = match option_env!("GHOST_SERVER") {
    Some(server) => server,
    None => "https://ghostac.1jm.dev",
};
const TIMEOUT: Duration = Duration::from_secs(60);
const SUBMISSION_ATTEMPTS: u32 = 4;
const RETRY_DELAY: Duration = Duration::from_secs(3);

#[derive(Deserialize)]
pub struct Invitation {
    requested_by: String,
}

impl Invitation {
    /// Name of the requester without control characters, which could misrepresent the request.
    pub fn requester(&self) -> String {
        self.requested_by
            .chars()
            .filter(|character| !character.is_control())
            .collect()
    }
}

#[derive(Deserialize)]
pub struct Scan {
    pub token: String,
    pub rules: Database,
}

#[derive(Deserialize)]
struct InvitationResponse {
    invitation: Invitation,
}

#[derive(Deserialize)]
struct ErrorResponse {
    error: String,
}

#[derive(Serialize)]
struct StartRequest {
    scanner_version: &'static str,
}

pub struct Client {
    http: blocking::Client,
}

impl Client {
    pub fn new() -> anyhow::Result<Self> {
        let http = blocking::Client::builder()
            .user_agent(USER_AGENT)
            .timeout(TIMEOUT)
            .build()
            .context("The connection could not be prepared")?;
        Ok(Self { http })
    }

    /// Looks up who requested the scan without consuming the code.
    pub fn invitation(&self, code: &str) -> anyhow::Result<Invitation> {
        let request = self.http.get(format!("{SERVER}/api/invitations/{code}"));
        let response: InvitationResponse = send(request)?
            .json()
            .context("The server sent an unexpected response")?;
        Ok(response.invitation)
    }

    /// Consumes the code in exchange for an upload token and the current rules.
    pub fn start(&self, code: &str) -> anyhow::Result<Scan> {
        let request = self
            .http
            .post(format!("{SERVER}/api/scan/{code}/start"))
            .json(&StartRequest {
                scanner_version: VERSION,
            });
        send(request)?
            .json()
            .context("This scanner is outdated. Download it again")
    }

    /// Uploads the compressed report, retrying while the server cannot be reached.
    pub fn submit(&self, token: &str, report: &[u8]) -> anyhow::Result<()> {
        let mut attempt = 1;
        loop {
            let result = self
                .http
                .put(format!("{SERVER}/api/scan/report"))
                .bearer_auth(token)
                .header(CONTENT_TYPE, "application/gzip")
                .body(report.to_vec())
                .send();
            let retryable = match &result {
                Ok(response) => response.status().is_server_error(),
                Err(_) => true,
            };
            if retryable && attempt < SUBMISSION_ATTEMPTS {
                thread::sleep(RETRY_DELAY * attempt);
                attempt += 1;
                continue;
            }
            check(result.context("The report could not be sent")?)?;
            return Ok(());
        }
    }
}

fn send(request: RequestBuilder) -> anyhow::Result<Response> {
    check(
        request
            .send()
            .context("The server could not be reached. Check your internet connection")?,
    )
}

/// Converts an unsuccessful response into the error message sent by the server.
fn check(response: Response) -> anyhow::Result<Response> {
    let status = response.status();
    if status.is_success() {
        return Ok(response);
    }
    if status == StatusCode::UNAUTHORIZED {
        bail!("The session is no longer accepting reports. Ask staff whether it arrived");
    }
    match response.json::<ErrorResponse>() {
        Ok(ErrorResponse { error }) => bail!(error),
        Err(_) => bail!("The server responded with {status}"),
    }
}
