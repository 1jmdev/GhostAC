import { QueryClientProvider } from "@tanstack/react-query"
import { BrowserRouter, Route, Routes } from "react-router-dom"
import { Layout } from "@/components/layout/Layout"
import { RequireUser } from "@/components/layout/RequireUser"
import { ToastProvider } from "@/components/ui/toast"
import { queryClient } from "@/lib/query"
import { Faq } from "@/pages/Faq"
import { Home } from "@/pages/Home"
import { NotFound } from "@/pages/NotFound"
import { Player } from "@/pages/Player"
import { Privacy } from "@/pages/Privacy"
import { Session } from "@/pages/Session"
import { Sessions } from "@/pages/Sessions"
import { Terms } from "@/pages/Terms"

function App() {
    return (
        <QueryClientProvider client={queryClient}>
            <ToastProvider>
                <BrowserRouter>
                    <Routes>
                        <Route element={<Layout />}>
                            <Route path="/" element={<Home />} />
                            <Route path="/faq" element={<Faq />} />
                            <Route path="/privacy" element={<Privacy />} />
                            <Route path="/terms" element={<Terms />} />
                            <Route path="/s/:code" element={<Player />} />
                            <Route element={<RequireUser />}>
                                <Route
                                    path="/sessions"
                                    element={<Sessions />}
                                />
                                <Route
                                    path="/sessions/:id"
                                    element={<Session />}
                                />
                            </Route>
                            <Route path="*" element={<NotFound />} />
                        </Route>
                    </Routes>
                </BrowserRouter>
            </ToastProvider>
        </QueryClientProvider>
    )
}

export default App
