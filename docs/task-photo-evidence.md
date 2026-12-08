# Task photo evidence

Crews select a visit and expand a checklist item in Tasks. Each before or after upload records the visit, checklist item, phase and upload identity. A network replay reuses the upload identity. The visit total increments when the pending upload is completed. Evidence without a task association remains under General visit.

A missed capture records the phase, staff explanation, author and time. Each task accepts one reason per phase. The customer report can show the task label and delivered photo. The staff explanation stays in the internal workflow.

## Local browser review

A private S3-compatible bucket supports reviewing real uploads without cloud resources. Set `S3_PHOTO_ENDPOINT` to the HTTPS origin reachable by the phone. If the API reaches storage at a different address, set `S3_PHOTO_INTERNAL_ENDPOINT` for object inspection and thumbnail generation. Forward the bucket path and original Host header without rewriting the signed path. Keep credentials on the server and disable access logging of signed query strings on this route.

Verify the browser can upload a photo, load its thumbnail after a refresh, and open the original through its signed link. An unsigned request to the same object should be denied. Review at least two tasks on the same fictional visit to catch a visit-level association error.
