use ghost_core::{
    Signatures,
    signatures::{Matcher, Settings, Subject},
};

const RULES: &str = concat!(
    include_str!("../../../rules/environment.toml"),
    include_str!("../../../rules/clients.toml"),
    include_str!("../../../rules/modules.toml"),
    include_str!("../../../rules/rules.toml"),
    include_str!("../../../rules/mixins.toml"),
);

fn load() -> Signatures {
    Signatures::new(toml::from_str(RULES).expect("rules parse"))
}

fn hits(matcher: &Matcher, haystack: &[u8]) -> Vec<String> {
    let mut labels = Vec::new();
    matcher.scan(haystack, |hit| labels.push(hit.label.to_owned()));
    labels
}

fn utf16(text: &str) -> Vec<u8> {
    text.encode_utf16().flat_map(u16::to_le_bytes).collect()
}

#[test]
fn database_parses_and_every_rule_is_satisfiable() {
    let signatures = load();
    let database = &signatures.database;
    assert!(database.clients.len() > 100);
    for rule in &database.rules {
        let available = rule.strings.len() + rule.imports.len() + rule.sections.len();
        assert!(
            rule.minimum >= 1 && rule.minimum <= available,
            "rule {} is unsatisfiable",
            rule.tag
        );
    }
    let texts = (database.clients.iter())
        .flat_map(|client| client.strings.iter().chain(&client.domains))
        .chain(database.modules.iter().flat_map(|module| &module.strings))
        .chain(database.rules.iter().flat_map(|rule| &rule.strings));
    for text in texts {
        assert!(text.len() >= 4, "pattern {text:?} is too short to match");
    }
    for client in &database.clients {
        assert!(
            !client.strings.is_empty() || !client.domains.is_empty(),
            "client {} has no patterns",
            client.name
        );
    }
}

#[test]
fn client_patterns_match_dotted_and_utf16_forms() {
    let matcher = Matcher::new(
        [(Subject::Client(0), "net/ccbluex/liquidbounce")],
        Settings::default(),
    );
    assert_eq!(hits(&matcher, b"Lnet/ccbluex/liquidbounce/Main;").len(), 1);
    assert_eq!(hits(&matcher, b"at net.ccbluex.liquidbounce.Main").len(), 1);
    assert_eq!(hits(&matcher, &utf16("net.ccbluex.liquidbounce")).len(), 1);
}

#[test]
fn module_boundaries_accept_camel_case_and_reject_embedded_words() {
    let settings = Settings {
        boundary: true,
        fullwidth: true,
    };
    let matcher = Matcher::new([(Subject::Module(0), "Reach")], settings);
    assert_eq!(hits(&matcher, b"module Reach enabled").len(), 1);
    assert_eq!(hits(&matcher, b"class ReachModule").len(), 1);
    assert!(hits(&matcher, b"getReach()").is_empty());
    assert!(hits(&matcher, b"module reach enabled").is_empty());
    assert!(hits(&matcher, b"the player reached the end").is_empty());
    assert!(hits(&matcher, b"overreach").is_empty());
    assert_eq!(hits(&matcher, "Ｒｅａｃｈ".as_bytes()).len(), 1);
    assert_eq!(hits(&matcher, &utf16("[Reach]")).len(), 1);
}

#[test]
fn domains_resolve_to_clients_including_subdomains() {
    let signatures = load();
    let database = &signatures.database;
    assert_eq!(
        database
            .client_for_domain("auth.vape.gg.")
            .map(|client| client.name.as_str()),
        Some("Vape V4")
    );
    assert!(database.client_for_domain("notvape.gg").is_none());
}

#[test]
fn matches_are_found_at_every_offset_and_do_not_overlap() {
    let matcher = Matcher::new(
        [
            (Subject::Client(0), "abcd"),
            (Subject::Client(1), "abcdef"),
            (Subject::Client(2), "cdefgh"),
        ],
        Settings::default(),
    );
    for offset in 0..9 {
        let mut haystack = vec![b'-'; offset];
        haystack.extend_from_slice(b"abcdefghabcdcdefgh");
        assert_eq!(hits(&matcher, &haystack), ["abcd", "abcd", "cdefgh"]);
    }
    assert!(hits(&matcher, b"abc").is_empty());
    assert_eq!(hits(&matcher, b"abcd"), ["abcd"]);
}
