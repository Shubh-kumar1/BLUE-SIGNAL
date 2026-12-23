"""Run real ONNX inference on synthetic, non-sensitive inputs."""
import io
from pathlib import Path
import sys
import unittest

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend/app/services"))
import cpu_inference as cpu
from embed import encode


class ModelRegression(unittest.TestCase):
    def test_language(self):
        for message in ("Street is flooded", "सड़क पर पानी भर गया", "road pe pani bhar gaya"):
            with self.subTest(message=message):
                scores = cpu.text_scores(message.encode())
                self.assertEqual(scores.shape, (3,))
                self.assertAlmostEqual(float(scores.sum()), 1, places=5)
                self.assertEqual(scores.argmax(), 0)

    def test_photo(self):
        buffer = io.BytesIO()
        Image.new("RGB", (320, 240), "#264780").save(buffer, "JPEG")
        logits = cpu.photo_logits(buffer.getvalue())
        self.assertEqual(logits.shape, (4,))
        self.assertTrue(np.isfinite(logits).all())
        self.assertGreater(np.ptp(logits), 0)

    def test_multilingual_ranking(self):
        vectors = np.asarray(encode(["The street is flooded", "सड़क पर बाढ़ है", "I like chocolate cake"]))
        self.assertEqual(vectors.shape, (3, 384))
        np.testing.assert_allclose(np.linalg.norm(vectors, axis=1), 1, atol=1e-5)
        self.assertGreater(vectors[0] @ vectors[1], vectors[0] @ vectors[2])


if __name__ == "__main__":
    unittest.main()

