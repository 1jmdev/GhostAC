import { Link } from "react-router-dom"
import { Document } from "@/components/layout/Document"
import { CONTACT_EMAIL, LEGAL_UPDATED } from "@/lib/legal"

export function Privacy() {
    return (
        <Document title="Privacy Policy" updated={LEGAL_UPDATED}>
            <p>
                Ghost Anticheat is a screenshare tool for Minecraft servers.
                This policy explains what the scanner and this website collect,
                why, who else processes it and how long it is kept.
            </p>

            <h2>Who is responsible</h2>
            <p>
                The controller of the data is <strong>1jmdev</strong>, the
                operator of Ghost Anticheat at ghostac.1jm.dev. You can reach us
                at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> for
                any question or request about your data.
            </p>
            <p>
                The staff team of the server that sent you the scan link decides
                why it wants the report and what it does with the result, for
                example banning or clearing a player. For those decisions the
                server is responsible itself.
            </p>

            <h2>What the scanner collects</h2>
            <p>
                The scanner collects nothing until you read the notice and
                agree. When you agree, it inspects your computer and uploads a
                report containing:
            </p>
            <ul>
                <li>
                    <strong>System details:</strong> computer name, operating
                    system and version, the time the computer started, whether
                    the scanner ran as administrator and the number of running
                    Minecraft processes.
                </li>
                <li>
                    <strong>Processes:</strong> names, process IDs and command
                    lines of running programs that match a rule, including the
                    Minecraft launch arguments.
                </li>
                <li>
                    <strong>Memory:</strong> short excerpts and addresses from
                    the memory of running Minecraft processes where a cheat
                    signature was found.
                </li>
                <li>
                    <strong>File paths:</strong> paths and details of mods,
                    executables and other files that match a rule.
                </li>
                <li>
                    <strong>Usage traces:</strong> records of recently run
                    programs from Prefetch, the USN journal, BAM, the recycle
                    bin and shell history, with their timestamps.
                </li>
                <li>
                    <strong>System records:</strong> registry keys and values,
                    and event log entries that suggest logs were cleared or
                    tools were blocked.
                </li>
                <li>
                    <strong>Network:</strong> DNS cache and hosts file entries
                    for known cheat domains.
                </li>
                <li>
                    <strong>Device and accounts:</strong> a one-way hash of the
                    operating system installation identifier, and the UUIDs and
                    names of Minecraft accounts saved by launchers or used by
                    the running game. Teams on a paid plan use them to keep a
                    profile per player and to show accounts that were used on
                    the same computer. They are never shared between teams and
                    are not included in public report links.
                </li>
            </ul>
            <p>
                Only items that match a detection rule are included, not a full
                listing of your files or programs. Before upload, your user name
                is removed from file paths and access tokens are removed from
                launch arguments.
            </p>

            <h2>What the website collects</h2>
            <ul>
                <li>
                    <strong>Staff accounts:</strong> your Discord ID, user name
                    and avatar when you log in with Discord, a login cookie, and
                    the teams you belong to with your role in each.
                </li>
                <li>
                    <strong>Sessions:</strong> the player name entered by staff,
                    the staff member and team that requested it, the scan code,
                    scan status, verdict, timestamps, the scanner and rule
                    versions, and notes staff write about the decision taken.
                    Notes are visible to the team only and are deleted with the
                    session.
                </li>
                <li>
                    <strong>Connection data:</strong> your IP address and
                    browser details, processed by our hosting provider to
                    deliver and protect the website.
                </li>
            </ul>
            <p>We do not use analytics, advertising or tracking cookies.</p>

            <h2>Legal basis</h2>
            <p>
                The scan is based on your <strong>consent</strong> (Article
                6(1)(a) GDPR), given in the scanner before anything is
                collected. You can refuse, or close the scanner before the
                upload finishes, and nothing is sent. Once a report is uploaded
                you can still withdraw consent and ask for it to be deleted.
            </p>
            <p>
                Staff accounts and sessions are processed because they are
                needed to provide the service you asked for (Article 6(1)(b)
                GDPR). Connection data is processed for security in our
                legitimate interest (Article 6(1)(f) GDPR).
            </p>

            <h2>Who receives the data</h2>
            <ul>
                <li>
                    <strong>The server's staff team.</strong> The report can be
                    opened by the members of the team that requested the scan:
                    its owner, admins and screensharers.
                </li>
                <li>
                    <strong>People with a public link.</strong> The staff member
                    who requested the scan, or a team admin, can create a long,
                    unguessable link to the report, for example for an appeal.
                    Anyone who has that link can read the report without logging
                    in until the link expires (after 1 hour, 24 hours or 7 days,
                    or never on paid plans, as chosen by staff), is revoked, or
                    the report is deleted.
                </li>
                <li>
                    <strong>Cloudflare, Inc.</strong> hosts the website and
                    stores sessions and reports (Workers, D1 and R2). Data may
                    be processed outside the EU under the EU Standard
                    Contractual Clauses and the EU-US Data Privacy Framework.
                </li>
                <li>
                    <strong>Modrinth</strong> receives the SHA-1 hashes of your
                    mod files so the scanner can check whether they are
                    published, unmodified mods. Only the hashes are sent, not
                    the files, file names or anything else about you.
                </li>
                <li>
                    <strong>Stripe and Link</strong> process payments for teams
                    on a paid plan, acting as merchant of record. They receive
                    the billing details staff enter at checkout, never data
                    about scanned players.
                </li>
                <li>
                    <strong>Discord</strong> handles staff login. Players do not
                    need a Discord account.
                </li>
            </ul>
            <p>We never sell data or share it for advertising.</p>

            <h2>How long it is kept</h2>
            <p>
                Sessions and reports are deleted automatically after the
                retention period of the team that requested the scan:{" "}
                <strong>3 days</strong> on the free plan and{" "}
                <strong>1 year</strong> on paid plans. Staff on a paid plan can
                pin a session as evidence, which keeps it until they unpin or
                delete it, or the team leaves its paid plan. Player profiles and
                the accounts seen on a device are kept until the team is deleted
                or you ask for their deletion. A link that is not used expires
                after 30 minutes. Deleting a team deletes all its sessions and
                reports immediately. Team invitation links expire after 7 days.
                Staff accounts are kept until the staff member asks for
                deletion. Cloudflare keeps connection logs for a short time
                according to its own policy.
            </p>
            <p>
                The scanner installs nothing and keeps nothing on your computer.
                Delete the downloaded file to remove it.
            </p>

            <h2>Your rights and deletion requests</h2>
            <p>
                You have the right to access, correct and delete your data, to
                restrict or object to its processing, to receive it in a
                portable format and to withdraw consent at any time.
            </p>
            <p>
                To have a report or player profile deleted early, email{" "}
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with
                your scan code and the approximate time of the scan. Staff can
                also delete sessions directly in the dashboard. We answer within
                30 days, usually much sooner.
            </p>
            <p>
                You can also file a complaint with the data protection authority
                in your country.
            </p>

            <h2>Children</h2>
            <p>
                Many Minecraft players are younger than 16. In the EU, a person
                under 16 (or a lower age set by their country, at least 13)
                cannot give consent on their own.{" "}
                <strong>
                    If you are under that age, ask a parent or guardian to read
                    this policy and agree with you before you run the scan.
                </strong>{" "}
                Nobody can force you to run it; if you do not want to, close the
                scanner and tell the staff member.
            </p>
            <p>
                A parent or guardian can ask us to delete a child's report at
                any time using the contact above. If we learn that a report was
                uploaded without valid consent, we delete it.
            </p>

            <h2>Changes</h2>
            <p>
                If this policy changes, the date at the top changes too.
                Questions about the scan itself are answered in the{" "}
                <Link to="/faq">player FAQ</Link>.
            </p>
        </Document>
    )
}
