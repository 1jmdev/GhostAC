//! Modrinth lookup of published mod files by SHA-1 digest.

use std::{
    collections::{HashMap, HashSet},
    time::Duration,
};

use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};

use crate::error::Result;

const API: &str = "https://api.modrinth.com/v2";
const USER_AGENT: &str = concat!("GhostAnticheat/", env!("CARGO_PKG_VERSION"));
const TIMEOUT: Duration = Duration::from_secs(20);
const ALGORITHM: &str = "sha1";

/// Published Modrinth release that a local file matches byte for byte.
#[derive(Clone, Debug, Serialize)]
pub struct ModrinthRelease {
    pub project_id: String,
    pub version_id: String,
    pub version_number: String,
    pub title: Option<String>,
    pub slug: Option<String>,
}

#[derive(Serialize)]
struct VersionRequest<'a> {
    hashes: &'a [String],
    algorithm: &'static str,
}

#[derive(Deserialize)]
struct Version {
    id: String,
    project_id: String,
    version_number: String,
}

#[derive(Deserialize)]
struct Project {
    id: String,
    slug: String,
    title: String,
}

/// Releases published on Modrinth for the given SHA-1 digests, keyed by digest.
///
/// Digests without a published file are absent from the result.
pub fn releases(hashes: &[String]) -> Result<HashMap<String, ModrinthRelease>> {
    if hashes.is_empty() {
        return Ok(HashMap::new());
    }
    let client = client()?;
    let versions = versions(&client, hashes)?;
    let projects = projects(&client, &versions).unwrap_or_default();
    Ok(versions
        .into_iter()
        .map(|(hash, version)| {
            let project = projects.get(&version.project_id);
            let release = ModrinthRelease {
                title: project.map(|project| project.title.clone()),
                slug: project.map(|project| project.slug.clone()),
                project_id: version.project_id,
                version_id: version.id,
                version_number: version.version_number,
            };
            (hash, release)
        })
        .collect())
}

/// The given SHA-1 digests that belong to a file published on Modrinth.
pub fn published(hashes: &[String]) -> Result<HashSet<String>> {
    if hashes.is_empty() {
        return Ok(HashSet::new());
    }
    Ok(versions(&client()?, hashes)?.into_keys().collect())
}

fn client() -> Result<Client> {
    Ok(Client::builder()
        .user_agent(USER_AGENT)
        .timeout(TIMEOUT)
        .build()?)
}

fn versions(client: &Client, hashes: &[String]) -> Result<HashMap<String, Version>> {
    Ok(client
        .post(format!("{API}/version_files"))
        .json(&VersionRequest {
            hashes,
            algorithm: ALGORITHM,
        })
        .send()?
        .error_for_status()?
        .json()?)
}

fn projects(
    client: &Client,
    versions: &HashMap<String, Version>,
) -> Result<HashMap<String, Project>> {
    let mut identifiers: Vec<&str> = versions
        .values()
        .map(|version| version.project_id.as_str())
        .collect();
    identifiers.sort_unstable();
    identifiers.dedup();
    let projects: Vec<Project> = client
        .get(format!(
            "{API}/projects?ids={}",
            serde_json::to_string(&identifiers)?
        ))
        .send()?
        .error_for_status()?
        .json()?;
    Ok(projects
        .into_iter()
        .map(|project| (project.id.clone(), project))
        .collect())
}
