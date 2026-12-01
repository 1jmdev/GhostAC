import { useQuery } from "@tanstack/react-query"
import { api, hasStatus } from "@/lib/api"

export const useUser = () =>
    useQuery({
        queryKey: ["user"],
        queryFn: async () => {
            try {
                return (await api.user()).user
            } catch (error) {
                if (hasStatus(error, 401)) {
                    return null
                }

                throw error
            }
        },
    })
