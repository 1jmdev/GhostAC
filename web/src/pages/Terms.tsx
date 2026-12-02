import { Link } from "react-router-dom"
import { Document } from "@/components/layout/Document"
import { CONTACT_EMAIL, LEGAL_UPDATED } from "@/lib/legal"

export function Terms() {
    return (
        <Document title="Terms of Use" updated={LEGAL_UPDATED}>
            <p>
                These terms apply to the Ghost Anticheat website and scanner,
                operated by 1jmdev. By using either, you agree to them. How we
                handle data is described in the{" "}
                <Link to="/privacy">privacy policy</Link>.
            </p>

            <h2>The service</h2>
            <p>
                Ghost Anticheat lets Minecraft server staff ask a player to scan
                their computer for cheats and read the result. It is free and
                its source code is published under the MIT License.
            </p>

            <h2>Staff</h2>
            <ul>
                <li>
                    Only send scan links to players who play on a server you
                    moderate, and only for the purpose of checking for cheats.
                </li>
                <li>
                    Never pressure a player into agreeing by threats beyond the
                    normal rules of your server, and never ask a player to run
                    the scanner on a computer that is not theirs or that they
                    may not use for this.
                </li>
                <li>
                    Treat reports as confidential. Do not publish them or share
                    them outside the staff who need them.
                </li>
                <li>
                    You are responsible for the decisions you make based on a
                    report, and for following the law that applies to your
                    server and its players.
                </li>
                <li>Keep your Discord account and your scan links secure.</li>
            </ul>

            <h2>Players</h2>
            <ul>
                <li>
                    Only run the scanner on your own computer, or one you are
                    allowed to use, and only after reading the consent notice.
                </li>
                <li>
                    If you are under 16, or under the age of digital consent in
                    your country, ask a parent or guardian before you agree.
                </li>
                <li>
                    You may refuse a scan. What a server does if you refuse is
                    decided by that server, not by us.
                </li>
            </ul>

            <h2>Not allowed</h2>
            <ul>
                <li>
                    Using the service to spy on, harass or collect data about
                    anyone, or for any purpose other than cheat detection.
                </li>
                <li>
                    Tampering with the scanner or its uploads, faking reports,
                    or attacking or overloading the website.
                </li>
                <li>
                    Getting around access controls, or reading reports that were
                    not requested by you.
                </li>
            </ul>
            <p>
                We may suspend accounts or block access that breaks these terms.
            </p>

            <h2>Results are not proof</h2>
            <p>
                The scanner looks for known signs of cheating. It can miss
                cheats and it can flag legitimate software. A report is a tool
                to support a staff decision, not a final judgment. Look at the
                evidence before acting on it.
            </p>

            <h2>No warranty</h2>
            <p>
                The service is provided as is, without any warranty. It may be
                changed, interrupted or discontinued at any time. As far as the
                law allows, we are not liable for any damage resulting from its
                use, including bans, missed cheats or lost data. Nothing in
                these terms limits rights you have under consumer protection law
                that cannot be waived.
            </p>

            <h2>Changes and contact</h2>
            <p>
                We may update these terms. The date at the top shows the latest
                version, and continuing to use the service means you accept it.
                Questions can be sent to{" "}
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
            </p>
        </Document>
    )
}
