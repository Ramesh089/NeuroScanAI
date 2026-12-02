const MAX_UPLOAD_BYTES = readPositiveNumber(import.meta.env.VITE_NEUROSCAN_MAX_UPLOAD_BYTES, 10 * 1024 * 1024);
const MIN_IMAGE_DIMENSION = readPositiveNumber(import.meta.env.VITE_NEUROSCAN_MIN_IMAGE_DIMENSION, 64);
const MAX_IMAGE_PIXELS = readPositiveNumber(import.meta.env.VITE_NEUROSCAN_MAX_IMAGE_PIXELS, 25_000_000);
const MAX_ASPECT_RATIO = readPositiveNumber(import.meta.env.VITE_NEUROSCAN_MAX_ASPECT_RATIO, 1.90);
const MIN_GRAYSCALE_RATIO = readUnitInterval(import.meta.env.VITE_NEUROSCAN_MIN_GRAYSCALE_RATIO, 0.90);
const MAX_BORDER_BRIGHTNESS = readUnitInterval(import.meta.env.VITE_NEUROSCAN_MAX_BORDER_BRIGHTNESS, 0.60);
const MIN_DARK_BORDER_RATIO = readUnitInterval(import.meta.env.VITE_NEUROSCAN_MIN_DARK_BORDER_RATIO, 0.25);
const MIN_CENTER_CONTRAST = readSignedUnitInterval(import.meta.env.VITE_NEUROSCAN_MIN_CENTER_CONTRAST, -0.15);
const MIN_CENTER_BRIGHT_RATIO = readUnitInterval(import.meta.env.VITE_NEUROSCAN_MIN_CENTER_BRIGHT_RATIO, 0.08);
const MAX_CENTER_OFFSET = readUnitInterval(import.meta.env.VITE_NEUROSCAN_MAX_CENTER_OFFSET, 0.45);
const MAX_UPLOAD_MEGABYTES = Number((MAX_UPLOAD_BYTES / (1024 * 1024)).toFixed(2));

export const BRAIN_MRI_INPUT_LIMITS = {
  minDimension: MIN_IMAGE_DIMENSION,
  maxMegabytes: MAX_UPLOAD_MEGABYTES,
};

const ERROR_DETAILS = {
  INVALID_FILE_TYPE: {
    message: "Unsupported format. Upload a JPG or PNG brain MRI.",
    suggestion: "Choose a JPEG or PNG image file.",
  },
  FILE_TOO_LARGE: {
    message: `File exceeds ${MAX_UPLOAD_MEGABYTES} MB. Please upload a smaller image.`,
    suggestion: "Choose an image below the configured upload and pixel limits.",
  },
  CORRUPTED_IMAGE: {
    message: "This file could not be read. Try another image.",
    suggestion: "Export or save the scan again as a JPG or PNG image.",
  },
  IMAGE_TOO_SMALL: {
    message: "Image resolution is too small to analyze.",
    suggestion: `Upload a brain MRI image that is at least ${MIN_IMAGE_DIMENSION} × ${MIN_IMAGE_DIMENSION} pixels.`,
  },
  NOT_BRAIN_MRI: {
    message: "This doesn't look like a brain MRI scan. Please upload a brain MRI image (T1, T2, or FLAIR).",
    suggestion: "Use a centered, grayscale brain MRI slice with a dark background.",
  },
  LOW_CONFIDENCE_UNCERTAIN: {
    message: "The scan quality is too low for a reliable analysis. Try a clearer brain MRI.",
    suggestion: "Upload a clear, centered brain MRI image (T1, T2, or FLAIR).",
  },
};

function readPositiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readUnitInterval(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : fallback;
}

function readSignedUnitInterval(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= -1 && parsed <= 1 ? parsed : fallback;
}

function invalid(errorCode, dimensions = null, message = null, suggestion = null) {
  return {
    valid: false,
    error_code: errorCode,
    message: message || ERROR_DETAILS[errorCode].message,
    suggestion: suggestion || ERROR_DETAILS[errorCode].suggestion,
    dimensions,
  };
}

async function decodeImage(file) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        dispose: () => bitmap.close(),
      };
    } catch {
      // Fall back to the browser image decoder for formats it supports differently.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      dispose: () => URL.revokeObjectURL(objectUrl),
    });
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("The image could not be decoded."));
    };
    image.src = objectUrl;
  });
}

function inspectBrainShape(source) {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 96;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas image inspection is unavailable.");

  context.drawImage(source, 0, 0, 96, 96);
  const pixels = context.getImageData(0, 0, 96, 96).data;
  const luminance = new Float32Array(96 * 96);
  let grayscalePixels = 0;
  let foregroundPixels = 0;
  let borderLuminance = 0;
  let borderPixels = 0;
  let darkBorderPixels = 0;

  for (let y = 0; y < 96; y += 1) {
    for (let x = 0; x < 96; x += 1) {
      const pixel = y * 96 + x;
      const offset = pixel * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const maximum = Math.max(red, green, blue);
      const minimum = Math.min(red, green, blue);
      const saturation = (maximum - minimum) / Math.max(maximum, 1);
      const light = (0.299 * red) + (0.587 * green) + (0.114 * blue);
      luminance[pixel] = light;

      if (maximum > 24) {
        foregroundPixels += 1;
        if (saturation <= 0.14) grayscalePixels += 1;
      }

      const isBorder = x < 6 || x >= 90 || y < 6 || y >= 90;
      if (isBorder) {
        borderPixels += 1;
        borderLuminance += light;
        if (light <= 76.5) darkBorderPixels += 1;
      }
    }
  }

  const grayscaleRatio = foregroundPixels ? grayscalePixels / foregroundPixels : 0;
  const borderBrightness = borderLuminance / borderPixels / 255;
  const darkBorderRatio = darkBorderPixels / borderPixels;
  const threshold = Math.max(55, (borderLuminance / borderPixels) + 25);
  let centerLuminance = 0;
  let centerPixels = 0;
  let brightCenterPixels = 0;
  let mass = 0;
  let weightedX = 0;
  let weightedY = 0;

  for (let y = 0; y < 96; y += 1) {
    for (let x = 0; x < 96; x += 1) {
      if (((x - 47.5) / 34) ** 2 + ((y - 47.5) / 39) ** 2 > 1) continue;
      const light = luminance[y * 96 + x];
      centerPixels += 1;
      centerLuminance += light;
      if (light > threshold) {
        brightCenterPixels += 1;
        const weight = light - threshold;
        mass += weight;
        weightedX += weight * x;
        weightedY += weight * y;
      }
    }
  }

  const centerMean = centerLuminance / centerPixels / 255;
  const centerContrast = centerMean - borderBrightness;
  const centerBrightRatio = brightCenterPixels / centerPixels;
  const centerOffset = mass
    ? Math.hypot((weightedX / mass - 47.5) / 48, (weightedY / mass - 47.5) / 48)
    : Infinity;

  return (
    grayscaleRatio >= MIN_GRAYSCALE_RATIO
    && borderBrightness <= MAX_BORDER_BRIGHTNESS
    && darkBorderRatio >= MIN_DARK_BORDER_RATIO
    && centerContrast >= MIN_CENTER_CONTRAST
    && centerBrightRatio >= MIN_CENTER_BRIGHT_RATIO
    && centerOffset <= MAX_CENTER_OFFSET
  );
}

export async function validateBrainMri(file) {
  if (!file) return invalid("CORRUPTED_IMAGE");

  const name = file.name.toLowerCase();
  const expectedMime = name.endsWith(".png")
    ? "image/png"
    : name.endsWith(".jpg") || name.endsWith(".jpeg")
      ? "image/jpeg"
      : null;
  const fileType = file.type.toLowerCase();
  const jpegAlias = expectedMime === "image/jpeg" && fileType === "image/jpg";
  if (!expectedMime || (fileType && fileType !== "application/octet-stream" && fileType !== expectedMime && !jpegAlias)) {
    return invalid("INVALID_FILE_TYPE");
  }
  if (file.size > MAX_UPLOAD_BYTES) return invalid("FILE_TOO_LARGE");

  try {
    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const isPng = expectedMime === "image/png"
      && header.length === 8
      && header[0] === 0x89
      && header[1] === 0x50
      && header[2] === 0x4e
      && header[3] === 0x47
      && header[4] === 0x0d
      && header[5] === 0x0a
      && header[6] === 0x1a
      && header[7] === 0x0a;
    const isJpeg = expectedMime === "image/jpeg"
      && header.length >= 3
      && header[0] === 0xff
      && header[1] === 0xd8
      && header[2] === 0xff;
    if (!isPng && !isJpeg) return invalid("CORRUPTED_IMAGE");
  } catch {
    return invalid("CORRUPTED_IMAGE");
  }

  let decoded;
  try {
    decoded = await decodeImage(file);
  } catch {
    return invalid("CORRUPTED_IMAGE");
  }

  const dimensions = { width: decoded.width, height: decoded.height };
  try {
    if (decoded.width < MIN_IMAGE_DIMENSION || decoded.height < MIN_IMAGE_DIMENSION) {
      return invalid("IMAGE_TOO_SMALL", dimensions);
    }
    if (decoded.width * decoded.height > MAX_IMAGE_PIXELS) {
      return invalid(
        "FILE_TOO_LARGE",
        dimensions,
        "Image dimensions exceed the supported pixel limit.",
        "Reduce the image dimensions and keep the file below 10 MB.",
      );
    }
    if (Math.max(decoded.width, decoded.height) / Math.min(decoded.width, decoded.height) > MAX_ASPECT_RATIO) {
      return invalid("NOT_BRAIN_MRI", dimensions);
    }
    if (!inspectBrainShape(decoded.source)) return invalid("NOT_BRAIN_MRI", dimensions);
    return { valid: true, error_code: null, message: "", suggestion: "", dimensions };
  } catch {
    return invalid("CORRUPTED_IMAGE", dimensions);
  } finally {
    decoded.dispose();
  }
}
