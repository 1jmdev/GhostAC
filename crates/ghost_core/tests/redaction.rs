use ghost_core::{Evidence, Finding, HostSummary, Module, Report, Severity, Verdict};

fn redacted(detail: &str) -> String {
    let report = Report {
        verdict: Verdict::Clean,
        host: HostSummary {
            os: String::new(),
            host: String::new(),
            boot_time: 0,
            elevated: true,
            game_processes: 0,
            device: None,
            player: None,
            accounts: Vec::new(),
        },
        modules: Vec::new(),
        started: 0,
        finished: 0,
        session: None,
        findings: vec![
            Finding::new(Module::Files, Severity::Low, "title").with_evidence(Evidence::Memory {
                pid: 1,
                address: u64::MAX,
                excerpt: detail.to_owned(),
            }),
        ],
    };
    let json = report.to_redacted_json().unwrap();
    let value: serde_json::Value = serde_json::from_slice(&json).unwrap();
    let evidence = &value["findings"][0]["evidence"][0];
    assert_eq!(evidence["address"], u64::MAX);
    evidence["excerpt"].as_str().unwrap().to_owned()
}

#[test]
fn personal_data_is_removed() {
    let cases = [
        (
            r"C:\Users\John Doe\mods\a.jar",
            r"C:\Users\<user>\mods\a.jar",
        ),
        (r"c:\\users\\john\\a", r"c:\\users\\<user>\\a"),
        ("C:/Users/john/a:b", "C:/Users/<user>/a:b"),
        ("/home/john/.minecraft", "/home/<user>/.minecraft"),
        ("--accessToken abc.def --x", "--accessToken <redacted> --x"),
        (
            r#"{"accessToken":"abc","a":1}"#,
            r#"{"accessToken":"<redacted>","a":1}"#,
        ),
        ("x eyJhbGciOiJIUzI1NiJ9.eyJzdWIi.sig y", "x <redacted> y"),
    ];
    for (input, expected) in cases {
        assert_eq!(redacted(input), expected);
    }
}

#[test]
fn unrelated_text_is_preserved() {
    for text in [
        r"C:\Windows\System32\a.dll",
        "-javaagent:agent.jar",
        "KillAura",
    ] {
        assert_eq!(redacted(text), text);
    }
}
