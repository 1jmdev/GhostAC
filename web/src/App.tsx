import { QueryClientProvider } from "@tanstack/react-query"
import { BrowserRouter, Route, Routes } from "react-router-dom"
import { Layout } from "@/components/layout/Layout"
import { RequireUser } from "@/components/layout/RequireUser"
import { TeamLayout } from "@/components/teams/TeamLayout"
import { ToastProvider } from "@/components/ui/toast"
import { queryClient } from "@/lib/query"
import { Billing } from "@/pages/Billing"
import { Faq } from "@/pages/Faq"
import { Home } from "@/pages/Home"
import { Join } from "@/pages/Join"
import { Members } from "@/pages/Members"
import { NotFound } from "@/pages/NotFound"
import { Player } from "@/pages/Player"
import { PlayerProfile } from "@/pages/PlayerProfile"
import { Players } from "@/pages/Players"
import { Privacy } from "@/pages/Privacy"
import { Session } from "@/pages/Session"
import { Sessions } from "@/pages/Sessions"
import { SharedReport } from "@/pages/SharedReport"
import { Teams } from "@/pages/Teams"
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
                            <Route path="/join/:code" element={<Join />} />
                            <Route
                                path="/r/:token"
                                element={<SharedReport />}
                            />
                            <Route element={<RequireUser />}>
                                <Route path="/teams" element={<Teams />} />
                                <Route
                                    path="/teams/:teamId"
                                    element={<TeamLayout />}
                                >
                                    <Route index element={<Sessions />} />
                                    <Route
                                        path="members"
                                        element={<Members />}
                                    />
                                    <Route
                                        path="players"
                                        element={<Players />}
                                    />
                                    <Route
                                        path="players/:id"
                                        element={<PlayerProfile />}
                                    />
                                    <Route
                                        path="billing"
                                        element={<Billing />}
                                    />
                                    <Route
                                        path="sessions/:id"
                                        element={<Session />}
                                    />
                                </Route>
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
