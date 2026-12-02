import { Link } from "react-router-dom"
import {
    Accordion,
    AccordionItem,
    AccordionPanel,
    AccordionTrigger,
} from "@/components/ui/accordion"
import { CONTACT_EMAIL } from "@/lib/legal"

const QUESTIONS = [
    {
        question: "Why was I asked to run a scan?",
        answer: "Staff on a Minecraft server you play on want to check that your client is free of cheats. Ghost Anticheat gives them a report instead of a long manual screenshare. The link shows who asked; only run it if you know and trust them.",
    },
    {
        question: "Is the scanner safe?",
        answer: "Yes. It is a single file that installs nothing, changes nothing and keeps nothing on your computer. Its full source code is public on GitHub. Download it only from the link the website gives you, never from a file someone sends you directly.",
    },
    {
        question: "Why does it need administrator access?",
        answer: "Reading the memory of the game and system records like Prefetch and the USN journal requires it. Without it, the scan is incomplete and staff see that it was incomplete.",
    },
    {
        question: "Windows says the file is unrecognised. What do I do?",
        answer: "SmartScreen warns about new programs that few people have downloaded yet. Click More info, then Run anyway. If you are unsure, compare the download address with the one shown on your scan page.",
    },
    {
        question: "What does it look at?",
        answer: "Running processes, the memory and launch arguments of Minecraft, your mods, programs you ran recently, network entries for cheat sites and signs that logs were cleared. Only things that match a detection rule go into the report, together with your computer name, system version, a hashed device identifier and the names of Minecraft accounts saved in your launchers.",
    },
    {
        question: "Can staff see my personal files, passwords or screen?",
        answer: "No. The scanner does not take screenshots, read documents or collect passwords. Your user name is removed from file paths and access tokens are removed from launch arguments before anything is uploaded.",
    },
    {
        question: "Who can see my report and for how long?",
        answer: "The staff team of the server that asked for the scan. Staff can also create a private link to the report, for example to show it during an appeal; anyone with that link can read it until it expires or is revoked. The report is deleted automatically after the team's retention period, between 3 days and 1 year depending on its plan, unless staff pin it as evidence.",
    },
    {
        question: "Why are my other Minecraft accounts collected?",
        answer: "Server staff on a paid plan see which accounts were used on the same computer, so a banned player cannot simply return on another account. The device identifier is a one-way hash: the server cannot recover your hardware or Windows ID from it, and it is only compared within the team that scanned you.",
    },
    {
        question: "Do I have to agree?",
        answer: "No. The scanner asks first, and if you refuse or close it, nothing is sent. What your server does when someone refuses is up to that server.",
    },
    {
        question: "I am under 16. Can I run it?",
        answer: "Ask a parent or guardian to read the privacy policy and agree with you first. In the EU, people under 16 (or a lower age in some countries) cannot give consent on their own.",
    },
    {
        question: "How long does the scan take?",
        answer: "Usually a few minutes. Keep Minecraft open while it runs so the game can be checked, and do not close the window until it says the report was sent.",
    },
    {
        question: "I was flagged but I do not cheat.",
        answer: "No scanner is perfect, and legitimate tools can sometimes match a rule. Each finding comes with its evidence. Explain the situation to the staff member, who makes the final decision.",
    },
    {
        question: "How do I get my report deleted?",
        answer: `Email ${CONTACT_EMAIL} with your scan code and the approximate time of the scan. A parent or guardian can ask for a child's report to be deleted too.`,
    },
]

export function Faq() {
    return (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-10 py-8">
            <header className="flex flex-col gap-3">
                <h1 className="font-heading font-semibold text-3xl tracking-tight">
                    Questions from players
                </h1>
                <p className="text-muted-foreground">
                    What happens when you run the scanner. For the full details
                    read the{" "}
                    <Link
                        className="text-foreground underline underline-offset-4"
                        to="/privacy"
                    >
                        privacy policy
                    </Link>
                    .
                </p>
            </header>
            <Accordion>
                {QUESTIONS.map(({ question, answer }) => (
                    <AccordionItem key={question}>
                        <AccordionTrigger>{question}</AccordionTrigger>
                        <AccordionPanel>
                            <p className="text-muted-foreground leading-relaxed">
                                {answer}
                            </p>
                        </AccordionPanel>
                    </AccordionItem>
                ))}
            </Accordion>
        </div>
    )
}
