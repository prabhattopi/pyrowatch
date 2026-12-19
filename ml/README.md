# PyroWatch ML Pipeline (`ml/`)

This directory holds the reproducible training, quantization, and evaluation pipeline for custom MRF hazard detection models (coming in **Phase 5**).

## Recommended Open-Source Datasets
- **ZeroWaste:** Industrial conveyor-belt waste sorting with clutter and occlusion.
- **WaRP (Waste Recycling Plant):** 28 recyclable categories captured in real sorting plants.
- **TACO (Trash Annotations in Context):** Litter & packaging detection across real-world backgrounds.
- **Custom Battery / E-Waste Extension:** Roboflow Universe lithium-ion battery, vape, cable, and plastic-film tangler sets.

## Artifact Rule
Raw datasets (`ml/data/`), PyTorch checkpoints (`*.pt`), and large ONNX binaries (`*.onnx`) are excluded by `.gitignore` to keep the Git repository fast and lightweight.
