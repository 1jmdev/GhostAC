import { SparklesIcon } from "lucide-react"
import {
    Accordion,
    AccordionItem,
    AccordionPanel,
    AccordionTrigger,
} from "@/components/ui/accordion"

const questions = [
    {
        question: "Is Pollen free to join?",
        answer: "Yes. Browse local plans, save favorites, and join public gatherings for free.",
    },
    {
        question: "Can I host something?",
        answer: "Absolutely. Create a page, set the capacity, and invite your neighborhood in a few minutes.",
    },
    {
        question: "Which cities are available?",
        answer: "We are starting in Prague, Berlin, Vienna, and Copenhagen, with more cities joining every month.",
    },
]

export function Faq() {
    return (
        <section className="py-24" id="faq">
            <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-2 lg:px-8">
                <div>
                    <SparklesIcon className="size-6 text-brand" />
                    <h2 className="mt-5 font-display text-5xl tracking-[-0.05em]">
                        A few things
                        <br />
                        you may wonder.
                    </h2>
                </div>
                <Accordion defaultValue={["question-0"]}>
                    {questions.map((item, index) => (
                        <AccordionItem
                            key={item.question}
                            value={`question-${index}`}
                        >
                            <AccordionTrigger className="py-6 text-base">
                                {item.question}
                            </AccordionTrigger>
                            <AccordionPanel className="max-w-xl pb-6 leading-7">
                                {item.answer}
                            </AccordionPanel>
                        </AccordionItem>
                    ))}
                </Accordion>
            </div>
        </section>
    )
}
