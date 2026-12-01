import { QueryCache, QueryClient } from "@tanstack/react-query"
import { isHTTPError } from "ky"
import { hasStatus } from "@/lib/api"

export const queryClient = new QueryClient({
    queryCache: new QueryCache({
        onError: (error, query) => {
            if (hasStatus(error, 401) && query.queryKey[0] !== "user") {
                queryClient.invalidateQueries({ queryKey: ["user"] })
            }
        },
    }),
    defaultOptions: {
        queries: {
            retry: (count, error) => !isHTTPError(error) && count < 2,
        },
    },
})
