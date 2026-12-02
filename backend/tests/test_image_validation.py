from io import BytesIO
import unittest

import numpy as np
from PIL import Image

from backend.services.image_validation import (
    ImageValidationError,
    MAX_UPLOAD_BYTES,
    prediction_is_uncertain,
    validate_image_bytes,
)


def make_brain_slice(size=128, color=False):
    yy, xx = np.mgrid[:size, :size]
    normalized_radius = ((xx - (size - 1) / 2) / (size * 0.34)) ** 2
    normalized_radius += ((yy - (size - 1) / 2) / (size * 0.39)) ** 2
    inside = normalized_radius <= 1
    intensity = np.where(inside, 55 + 165 * (1 - normalized_radius), 0)
    if color:
        image = np.stack((intensity, intensity * 0.2, intensity * 0.08), axis=2)
    else:
        image = np.repeat(intensity[:, :, None], 3, axis=2)
    buffer = BytesIO()
    Image.fromarray(np.uint8(np.clip(image, 0, 255))).save(buffer, format="JPEG")
    return buffer.getvalue()


class ImageValidationTests(unittest.TestCase):
    def test_accepts_centered_grayscale_brain_slice(self):
        image = validate_image_bytes(make_brain_slice(), "slice.jpg", "image/jpeg")
        self.assertEqual(image.shape, (128, 128, 3))

    def test_accepts_centered_grayscale_png(self):
        source = Image.open(BytesIO(make_brain_slice()))
        encoded = BytesIO()
        source.save(encoded, format="PNG")
        image = validate_image_bytes(encoded.getvalue(), "slice.png", "image/png")
        self.assertEqual(image.shape, (128, 128, 3))

    def test_rejects_unsupported_file_extension(self):
        with self.assertRaises(ImageValidationError) as raised:
            validate_image_bytes(b"not an image", "scan.gif", "image/gif")
        self.assertEqual(raised.exception.error_code, "INVALID_FILE_TYPE")

    def test_rejects_invalid_magic_bytes(self):
        with self.assertRaises(ImageValidationError) as raised:
            validate_image_bytes(b"not a jpeg", "scan.jpg", "image/jpeg")
        self.assertEqual(raised.exception.error_code, "CORRUPTED_IMAGE")

    def test_rejects_truncated_file_with_image_signature(self):
        with self.assertRaises(ImageValidationError) as raised:
            validate_image_bytes(b"\xff\xd8\xff" + b"\x00" * 24, "broken.jpg", "image/jpeg")
        self.assertEqual(raised.exception.error_code, "CORRUPTED_IMAGE")

    def test_rejects_file_over_upload_limit(self):
        with self.assertRaises(ImageValidationError) as raised:
            validate_image_bytes(b"x" * (MAX_UPLOAD_BYTES + 1), "large.jpg", "image/jpeg")
        self.assertEqual(raised.exception.error_code, "FILE_TOO_LARGE")

    def test_rejects_image_below_minimum_resolution(self):
        with self.assertRaises(ImageValidationError) as raised:
            validate_image_bytes(make_brain_slice(size=48), "small.jpg", "image/jpeg")
        self.assertEqual(raised.exception.error_code, "IMAGE_TOO_SMALL")

    def test_rejects_colorful_centered_image(self):
        with self.assertRaises(ImageValidationError) as raised:
            validate_image_bytes(make_brain_slice(color=True), "photo.jpg", "image/jpeg")
        self.assertEqual(raised.exception.error_code, "NOT_BRAIN_MRI")

    def test_uncertainty_gate_uses_probability_and_entropy(self):
        self.assertFalse(prediction_is_uncertain(np.array([0.85, 0.05, 0.05, 0.05])))
        self.assertTrue(prediction_is_uncertain(np.array([0.25, 0.25, 0.25, 0.25])))
        self.assertTrue(prediction_is_uncertain(np.array([0.59, 0.14, 0.14, 0.13])))


if __name__ == "__main__":
    unittest.main()
