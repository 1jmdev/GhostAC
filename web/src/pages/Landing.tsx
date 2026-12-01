import { About } from "@/components/About"
import { Events } from "@/components/Events"
import { Faq } from "@/components/Faq"
import { Footer } from "@/components/Footer"
import { Hero } from "@/components/Hero"
import { Navbar } from "@/components/Navbar"
import { Newsletter } from "@/components/Newsletter"

export function Landing() {
    return (
        <div className="min-h-screen bg-background text-foreground">
            <Navbar />
            <main>
                <Hero />
                <Events />
                <About />
                <Newsletter />
                <Faq />
            </main>
            <Footer />
        </div>
    )
}
