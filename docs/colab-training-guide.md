# PyroWatch Custom Model Training Guide (Google Colab T4 → ONNX)

> You do **not** need a local GPU or any paid cloud server. Google Colab's free T4 GPU trains a custom 6-class recycling hazard detector in ~20–45 minutes depending on dataset size.

---

## Step 1: Collect & Merge Open-Source Datasets
Organize your dataset in standard YOLO format with **these exact 6 class IDs** (matching `ml/data_template.yaml` and `src/domain/hazardTaxonomy.ts`):

| ID | Class Name | Where to Get Real Images |
| :--- | :--- | :--- |
| `0` | `li_ion_battery` | Roboflow Universe (`lithium-ion battery`, `pouch cell`, `vape`, `powerbank`) |
| `1` | `pressurized_can` | Roboflow Universe (`aerosol can`, `propane canister`, `spray can`) |
| `2` | `e_waste_device` | Roboflow Universe (`e-waste`, `pcb`, `old phone`, `circuit board`) |
| `3` | `tangler_film` | **ZeroWaste** (`soft_plastic`), Roboflow (`plastic bag`, `cable`, `wire`) |
| `4` | `wet_contaminant` | **TACO** (food-soiled wrappers, cups, organics) |
| `5` | `recyclable_clean` | **WaRP** (PET bottles, aluminum cans, clean cardboard) |

Folder layout inside `/content/pyrowatch_mrf`:
```text
pyrowatch_mrf/
├── images/
│   ├── train/
│   └── val/
└── labels/
    ├── train/
    └── val/
```

---

## Step 2: Run the Colab Notebook
1. Open [Google Colab](https://colab.research.google.com/).
2. Upload **`ml/train_pyrowatch_yolo.ipynb`** from this repo.
3. Top menu → **Runtime → Change runtime type → T4 GPU**.
4. Run cells **1 → 5** in order.
5. Cell 5 automatically produces two files:
   - **`best.onnx`** (simplified `opset 17`, ready for browser/edge deployment)
   - **`metrics.json`** (real Precision, Recall, mAP@50, mAP@50-95 per class)

*(Optional local evaluation)*:
```bash
pip install -r ml/requirements.txt
python ml/evaluate.py --weights best.pt --data ml/data_template.yaml --out ml/metrics.json
```

---

## Step 3: Inspect Real Accuracy Inside PyroWatch
1. Open PyroWatch → **`ML Benchmarks`** tab.
2. Click **`Upload metrics.json`**.
3. Verify **`Recall` on `li_ion_battery` & `pressurized_can`** first!
   *(Why Recall matters more than Precision in MRF safety: a false alarm slows a belt for 10 seconds, whereas a missed Li-ion battery can start a facility fire.)*

---

## Step 4: How Deploying the Custom Model Upgrades PyroWatch
| Before (Built-in COCO-80 Demo) | After (Custom Fine-Tuned `YOLO11n-ONNX`) |
| :--- | :--- |
| Uses `PROXY` labels (`cell phone` → `li_ion_battery`, `remote` → `e_waste_device`) | **DIRECT 6-class detection** (`li_ion_battery`, `vape`, `powerbank`, `aerosol can`, `plastic bag`) |
| Misses swollen pouch cells, loose 18650 cells & shredded plastic film | Specifically trained on **industrial conveyor clutter, angles & harsh lighting** |
| General confidence fluctuation on handheld electronics | Tuned **per-class Recall** + lower false positives on backgrounds |
| Needs proxy disclaimer pill | Clean **`DIRECT`** badge with verified `metrics.json` validation |

To ship the exported model in production:
1. Upload `best.onnx` to **Hugging Face Hub** or **Cloudflare R2** (both free tiers bypass static hosting's 25 MiB per-file limit).
2. Set `VITE_CUSTOM_MODEL_URL=https://your-cdn/pyrowatch_yolo11n.onnx` in `.env.local` (or Cloudflare Pages Environment Variables).
3. Wire an `onnxruntime-web` post-processor in `src/services/edgeVision.ts` — PyroWatch's taxonomy mapper already supports every direct class label out of the box!
