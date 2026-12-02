# Brain MRI input validation

`POST /api/analyze` uses the existing FastAPI backend. It verifies the upload size, allowed file type, JPEG/PNG signature, Pillow decoding, minimum dimensions, and image characteristics before invoking the tumor classifier. Rejected uploads are logged by error code only; filenames and image contents are not logged or persisted.

The browser performs the same lightweight checks before sending the file. Set corresponding frontend and backend values together so a file accepted in the browser is not rejected by the API:

| Backend environment variable | Frontend Vite variable | Default | Meaning |
| --- | --- | ---: | --- |
| `NEUROSCAN_MAX_UPLOAD_BYTES` | `VITE_NEUROSCAN_MAX_UPLOAD_BYTES` | `10485760` | Maximum upload size in bytes |
| `NEUROSCAN_MIN_IMAGE_DIMENSION` | `VITE_NEUROSCAN_MIN_IMAGE_DIMENSION` | `64` | Minimum width and height in pixels |
| `NEUROSCAN_MAX_IMAGE_PIXELS` | `VITE_NEUROSCAN_MAX_IMAGE_PIXELS` | `25000000` | Maximum decoded pixel count |
| `NEUROSCAN_MAX_ASPECT_RATIO` | `VITE_NEUROSCAN_MAX_ASPECT_RATIO` | `1.90` | Maximum long-side / short-side ratio |
| `NEUROSCAN_MIN_GRAYSCALE_RATIO` | `VITE_NEUROSCAN_MIN_GRAYSCALE_RATIO` | `0.90` | Minimum low-saturation foreground ratio |
| `NEUROSCAN_MAX_BORDER_BRIGHTNESS` | `VITE_NEUROSCAN_MAX_BORDER_BRIGHTNESS` | `0.60` | Maximum normalized image-border brightness |
| `NEUROSCAN_MIN_DARK_BORDER_RATIO` | `VITE_NEUROSCAN_MIN_DARK_BORDER_RATIO` | `0.25` | Minimum dark image-border ratio |
| `NEUROSCAN_MIN_CENTER_CONTRAST` | `VITE_NEUROSCAN_MIN_CENTER_CONTRAST` | `-0.15` | Minimum center-to-border contrast |
| `NEUROSCAN_MIN_CENTER_BRIGHT_RATIO` | `VITE_NEUROSCAN_MIN_CENTER_BRIGHT_RATIO` | `0.08` | Minimum bright-pixel ratio in the central ellipse |
| `NEUROSCAN_MAX_CENTER_OFFSET` | `VITE_NEUROSCAN_MAX_CENTER_OFFSET` | `0.45` | Maximum normalized offset of central image mass |

The backend also applies a tumor-model output uncertainty gate after inference:

| Backend environment variable | Default | Meaning |
| --- | ---: | --- |
| `NEUROSCAN_MIN_MAX_PROBABILITY` | `0.60` | Minimum top class probability |
| `NEUROSCAN_MAX_PREDICTION_ENTROPY` | `1.20` | Maximum four-class entropy, in nats |

These are heuristic input checks, not a separately trained brain-MRI detector. They can block obvious non-MRI images but cannot prove that every accepted image is a brain MRI; the model confidence/entropy check also occurs after the tumor classifier has run. The current gate should not be treated as clinical validation. A separately trained and evaluated MRI-vs-non-MRI model is needed for stronger domain assurance.

Validation errors return HTTP 4xx responses with `valid: false`, `error_code`, `message`, and `suggestion`. The available codes are `INVALID_FILE_TYPE`, `FILE_TOO_LARGE`, `CORRUPTED_IMAGE`, `IMAGE_TOO_SMALL`, `NOT_BRAIN_MRI`, and `LOW_CONFIDENCE_UNCERTAIN`.
