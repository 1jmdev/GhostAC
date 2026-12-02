const reportKey = (id: string) => `reports/${id}.json.gz`

export const saveReport = (
    bucket: R2Bucket,
    id: string,
    bytes: ArrayBuffer | Uint8Array
) =>
    bucket.put(reportKey(id), bytes, {
        httpMetadata: {
            contentType: "application/json",
            contentEncoding: "gzip",
        },
    })

export const findReport = (bucket: R2Bucket, id: string) =>
    bucket.get(reportKey(id))

export const deleteReports = (bucket: R2Bucket, ids: string[]) =>
    bucket.delete(ids.map(reportKey))
