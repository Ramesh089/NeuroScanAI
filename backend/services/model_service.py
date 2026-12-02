from pathlib import Path

import cv2
import numpy as np
import tensorflow as tf
from PIL import Image
from fastapi import HTTPException

from backend.services.image_validation import raise_if_prediction_is_uncertain


CLASS_NAMES = ["glioma", "meningioma", "notumor", "pituitary"]


class ModelService:
    def __init__(self, model_path: Path):
        self.model_path = model_path
        self.loaded = False
        self.model = None
        self.base_model = None
        self.load_error = None
        if not model_path.exists():
            self.load_error = f"Model file not found: {model_path}"
            return
        try:
            try:
                self.model = tf.keras.models.load_model(str(model_path), compile=False)
            except (TypeError, ValueError):
                self.model = self._load_from_weights(model_path)
            self.base_model = self.model.get_layer("efficientnetb0")
            self.loaded = True
        except (OSError, TypeError, ValueError, ImportError) as exc:
            self.load_error = str(exc)

    @staticmethod
    def _load_from_weights(model_path: Path):
        base_model = tf.keras.applications.EfficientNetB0(
            weights=None,
            include_top=False,
            input_shape=(224, 224, 3),
            name="efficientnetb0",
        )
        base_model.trainable = True
        for layer in base_model.layers[:-30]:
            layer.trainable = False
        for layer in base_model.layers:
            if isinstance(layer, tf.keras.layers.BatchNormalization):
                layer.trainable = False

        model = tf.keras.Sequential(
            [
                tf.keras.layers.Input(shape=(224, 224, 3), name="input_layer_1"),
                base_model,
                tf.keras.layers.GlobalAveragePooling2D(name="global_average_pooling2d"),
                tf.keras.layers.Dropout(0.3, name="dropout"),
                tf.keras.layers.Dense(128, activation="relu", name="dense"),
                tf.keras.layers.Dropout(0.3, name="dropout_1"),
                tf.keras.layers.Dense(4, activation="softmax", name="dense_1"),
            ],
            name="sequential",
        )
        model.load_weights(str(model_path))
        return model

    def model_info(self):
        return {
            "name": "Fine-tuned EfficientNetB0",
            "input_size": [224, 224],
            "input_format": "RGB, float32 pixel values in the 0–255 range",
            "class_order": CLASS_NAMES,
            "gradcam_layer": "top_conv",
        }

    def analyze(self, image_rgb: np.ndarray):
        if not self.loaded:
            raise HTTPException(status_code=503, detail="The inference model is unavailable.")

        image = Image.fromarray(image_rgb)
        original = np.array(image.resize((224, 224), Image.Resampling.BILINEAR), dtype=np.uint8)
        batch = np.expand_dims(original.astype(np.float32), axis=0)
        probabilities = self.model.predict(batch, verbose=0)[0]
        raise_if_prediction_is_uncertain(probabilities)
        predicted_index = int(np.argmax(probabilities))

        heatmap = self.gradcam(batch, predicted_index)
        heatmap_resized = cv2.resize(heatmap, (224, 224))
        heatmap_color = cv2.applyColorMap(np.uint8(255 * heatmap_resized), cv2.COLORMAP_JET)
        heatmap_color = cv2.cvtColor(heatmap_color, cv2.COLOR_BGR2RGB)
        overlay = cv2.addWeighted(original, 0.62, heatmap_color, 0.38, 0)

        def encode(rgb):
            success, encoded = cv2.imencode(".png", cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
            if not success:
                raise HTTPException(status_code=500, detail="Could not generate the analysis visualization.")
            import base64
            return "data:image/png;base64," + base64.b64encode(encoded.tobytes()).decode("ascii")

        probability_map = {name: round(float(value), 6) for name, value in zip(CLASS_NAMES, probabilities)}
        return {
            "status": "completed",
            "predicted_class": CLASS_NAMES[predicted_index],
            "confidence": round(float(probabilities[predicted_index]) * 100, 2),
            "probabilities": probability_map,
            "original_mri": encode(original),
            "gradcam_heatmap": encode(heatmap_color),
            "gradcam_overlay": encode(overlay),
        }

    def gradcam(self, batch, predicted_index):
        last_conv = self.base_model.get_layer("top_conv")
        feature_model = tf.keras.Model(
            inputs=self.base_model.input,
            outputs=[last_conv.output, self.base_model.output],
        )
        with tf.GradientTape() as tape:
            conv_output, base_output = feature_model(batch, training=False)
            x = base_output
            for layer in self.model.layers[1:]:
                x = layer(x, training=False)
            score = x[:, predicted_index]
        grads = tape.gradient(score, conv_output)
        pooled = tf.reduce_mean(grads, axis=(0, 1, 2))
        conv_output = conv_output[0]
        heatmap = tf.reduce_sum(conv_output * pooled, axis=-1)
        heatmap = tf.maximum(heatmap, 0)
        heatmap /= tf.reduce_max(heatmap) + 1e-10
        return heatmap.numpy()
