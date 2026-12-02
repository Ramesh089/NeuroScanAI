import math
import os
from io import BytesIO
from pathlib import Path

import numpy as np
from fastapi import UploadFile
from PIL import Image, UnidentifiedImageError


def _int_setting(name, default):
    value = os.getenv(name)
    if value is None:
        return default
    try:
        parsed = int(value)
    except ValueError as error:
        raise ValueError(f"{name} must be an integer.") from error
    if parsed <= 0:
        raise ValueError(f"{name} must be greater than zero.")
    return parsed


def _float_setting(name, default, minimum, maximum):
    value = os.getenv(name)
    if value is None:
        return default
    try:
        parsed = float(value)
    except ValueError as error:
        raise ValueError(f"{name} must be a number.") from error
    if not minimum <= parsed <= maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}.")
    return parsed


MAX_UPLOAD_BYTES = _int_setting("NEUROSCAN_MAX_UPLOAD_BYTES", 10 * 1024 * 1024)
MIN_IMAGE_DIMENSION = _int_setting("NEUROSCAN_MIN_IMAGE_DIMENSION", 64)
MAX_IMAGE_PIXELS = _int_setting("NEUROSCAN_MAX_IMAGE_PIXELS", 25_000_000)
MAX_ASPECT_RATIO = _float_setting("NEUROSCAN_MAX_ASPECT_RATIO", 1.90, 1.0, 5.0)
MIN_GRAYSCALE_RATIO = _float_setting("NEUROSCAN_MIN_GRAYSCALE_RATIO", 0.90, 0.0, 1.0)
MAX_BORDER_BRIGHTNESS = _float_setting("NEUROSCAN_MAX_BORDER_BRIGHTNESS", 0.60, 0.0, 1.0)
MIN_DARK_BORDER_RATIO = _float_setting("NEUROSCAN_MIN_DARK_BORDER_RATIO", 0.25, 0.0, 1.0)
MIN_CENTER_CONTRAST = _float_setting("NEUROSCAN_MIN_CENTER_CONTRAST", -0.15, -1.0, 1.0)
MIN_CENTER_BRIGHT_RATIO = _float_setting("NEUROSCAN_MIN_CENTER_BRIGHT_RATIO", 0.08, 0.0, 1.0)
MAX_CENTER_OFFSET = _float_setting("NEUROSCAN_MAX_CENTER_OFFSET", 0.45, 0.0, 1.0)
MIN_MAX_PROBABILITY = _float_setting("NEUROSCAN_MIN_MAX_PROBABILITY", 0.60, 0.0, 1.0)
MAX_PREDICTION_ENTROPY = _float_setting(
    "NEUROSCAN_MAX_PREDICTION_ENTROPY",
    1.20,
    0.0,
    math.log(4),
)

_ERRORS = {
    "INVALID_FILE_TYPE": (
        415,
        "Unsupported format. Upload a JPG or PNG brain MRI.",
        "Choose a JPEG or PNG image file.",
    ),
    "FILE_TOO_LARGE": (
        413,
        f"File exceeds {MAX_UPLOAD_BYTES / (1024 * 1024):g} MB. Please upload a smaller image.",
        "Choose an image below the configured upload and pixel limits.",
    ),
    "CORRUPTED_IMAGE": (
        400,
        "This file could not be read. Try another image.",
        "Export or save the scan again as a JPG or PNG image.",
    ),
    "IMAGE_TOO_SMALL": (
        422,
        "Image resolution is too small to analyze.",
        f"Upload a brain MRI image that is at least {MIN_IMAGE_DIMENSION} × {MIN_IMAGE_DIMENSION} pixels.",
    ),
    "NOT_BRAIN_MRI": (
        422,
        "This doesn't look like a brain MRI scan. Please upload a brain MRI image (T1, T2, or FLAIR).",
        "Use a centered, grayscale brain MRI slice with a dark background.",
    ),
    "LOW_CONFIDENCE_UNCERTAIN": (
        422,
        "The scan quality is too low for a reliable analysis. Try a clearer brain MRI.",
        "Upload a clear, centered brain MRI image (T1, T2, or FLAIR).",
    ),
}


class ImageValidationError(Exception):
    def __init__(self, error_code, message=None, suggestion=None):
        if error_code not in _ERRORS:
            raise ValueError(f"Unknown image validation code: {error_code}")
        status_code, default_message, default_suggestion = _ERRORS[error_code]
        super().__init__(message or default_message)
        self.error_code = error_code
        self.message = message or default_message
        self.suggestion = suggestion or default_suggestion
        self.status_code = status_code

    def as_response(self):
        return {
            "valid": False,
            "error_code": self.error_code,
            "message": self.message,
            "suggestion": self.suggestion,
        }


def _supported_format(filename, content_type):
    extension = Path(filename or "").suffix.lower()
    mime_type = (content_type or "").split(";", maxsplit=1)[0].strip().lower()
    extension_formats = {".jpg": "jpeg", ".jpeg": "jpeg", ".png": "png"}
    mime_formats = {"image/jpeg": "jpeg", "image/jpg": "jpeg", "image/png": "png"}
    if extension not in extension_formats:
        raise ImageValidationError("INVALID_FILE_TYPE")
    if mime_type not in ("", "application/octet-stream") and mime_type not in mime_formats:
        raise ImageValidationError("INVALID_FILE_TYPE")
    if mime_type in mime_formats and extension_formats[extension] != mime_formats[mime_type]:
        raise ImageValidationError("INVALID_FILE_TYPE")
    return extension_formats[extension]


def _verify_magic_bytes(content, expected_format):
    signatures = {
        "jpeg": content.startswith(b"\xff\xd8\xff"),
        "png": content.startswith(b"\x89PNG\r\n\x1a\n"),
    }
    if not signatures.get(expected_format, False):
        raise ImageValidationError("CORRUPTED_IMAGE")


def _check_brain_mri_shape(image_rgb):
    height, width = image_rgb.shape[:2]
    aspect_ratio = max(width, height) / min(width, height)
    if aspect_ratio > MAX_ASPECT_RATIO:
        raise ImageValidationError("NOT_BRAIN_MRI")

    sample = np.asarray(
        Image.fromarray(image_rgb).resize((96, 96), Image.Resampling.BILINEAR),
        dtype=np.float32,
    )
    maximum = sample.max(axis=2)
    minimum = sample.min(axis=2)
    saturation = np.divide(
        maximum - minimum,
        np.maximum(maximum, 1.0),
        out=np.zeros_like(maximum),
    )
    foreground = maximum > 24
    grayscale_ratio = (
        float(np.mean(saturation[foreground] <= 0.14))
        if np.any(foreground)
        else 0.0
    )
    if grayscale_ratio < MIN_GRAYSCALE_RATIO:
        raise ImageValidationError("NOT_BRAIN_MRI")

    luminance = sample @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    yy, xx = np.mgrid[:96, :96]
    border = (xx < 6) | (xx >= 90) | (yy < 6) | (yy >= 90)
    border_values = luminance[border] / 255.0
    border_brightness = float(border_values.mean())
    dark_border_ratio = float(np.mean(border_values <= 0.30))
    if border_brightness > MAX_BORDER_BRIGHTNESS or dark_border_ratio < MIN_DARK_BORDER_RATIO:
        raise ImageValidationError("NOT_BRAIN_MRI")

    center = ((xx - 47.5) / 34.0) ** 2 + ((yy - 47.5) / 39.0) ** 2 <= 1
    center_values = luminance[center]
    center_mean = float(center_values.mean() / 255.0)
    center_contrast = center_mean - border_brightness
    threshold = max(55.0, float(border_values.mean() * 255.0) + 25.0)
    center_bright_ratio = float(np.mean(center_values > threshold))
    if center_contrast < MIN_CENTER_CONTRAST or center_bright_ratio < MIN_CENTER_BRIGHT_RATIO:
        raise ImageValidationError("NOT_BRAIN_MRI")

    mass = np.where(center, np.maximum(luminance - threshold, 0.0), 0.0)
    if mass.sum() <= 0:
        raise ImageValidationError("NOT_BRAIN_MRI")
    center_x = float((mass * xx).sum() / mass.sum())
    center_y = float((mass * yy).sum() / mass.sum())
    center_offset = math.sqrt(((center_x - 47.5) / 48.0) ** 2 + ((center_y - 47.5) / 48.0) ** 2)
    if center_offset > MAX_CENTER_OFFSET:
        raise ImageValidationError("NOT_BRAIN_MRI")


def validate_image_bytes(content, filename, content_type):
    if len(content) > MAX_UPLOAD_BYTES:
        raise ImageValidationError("FILE_TOO_LARGE")

    expected_format = _supported_format(filename, content_type)
    _verify_magic_bytes(content, expected_format)

    try:
        with Image.open(BytesIO(content)) as image:
            if image.format.lower() != expected_format:
                raise ImageValidationError("CORRUPTED_IMAGE")
            width, height = image.size
            if width * height > MAX_IMAGE_PIXELS:
                raise ImageValidationError(
                    "FILE_TOO_LARGE",
                    "Image dimensions exceed the supported pixel limit.",
                    "Reduce the image dimensions and keep the file below 10 MB.",
                )
            image.verify()

        with Image.open(BytesIO(content)) as image:
            image.load()
            if image.width < MIN_IMAGE_DIMENSION or image.height < MIN_IMAGE_DIMENSION:
                raise ImageValidationError("IMAGE_TOO_SMALL")
            image_rgb = np.asarray(image.convert("RGB"), dtype=np.uint8)
    except ImageValidationError:
        raise
    except (
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
        OSError,
        SyntaxError,
        UnidentifiedImageError,
        ValueError,
    ) as error:
        raise ImageValidationError("CORRUPTED_IMAGE") from error

    _check_brain_mri_shape(image_rgb)
    return image_rgb


async def validate_brain_mri_upload(upload: UploadFile):
    content_type = upload.content_type or ""
    _supported_format(upload.filename, content_type)
    if upload.size is not None and upload.size > MAX_UPLOAD_BYTES:
        raise ImageValidationError("FILE_TOO_LARGE")

    content = await upload.read(MAX_UPLOAD_BYTES + 1)
    await upload.seek(0)
    if len(content) > MAX_UPLOAD_BYTES:
        raise ImageValidationError("FILE_TOO_LARGE")
    return validate_image_bytes(content, upload.filename, content_type)


def prediction_is_uncertain(probabilities):
    values = np.asarray(probabilities, dtype=np.float64)
    if values.ndim != 1 or values.size != 4 or not np.isfinite(values).all():
        return True
    total = float(values.sum())
    if total <= 0:
        return True
    normalized = np.clip(values / total, np.finfo(np.float64).tiny, 1.0)
    entropy = float(-np.sum(normalized * np.log(normalized)))
    return float(normalized.max()) < MIN_MAX_PROBABILITY or entropy > MAX_PREDICTION_ENTROPY


def raise_if_prediction_is_uncertain(probabilities):
    if prediction_is_uncertain(probabilities):
        raise ImageValidationError("LOW_CONFIDENCE_UNCERTAIN")
