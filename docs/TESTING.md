# PawConnect Testing & AI Evaluation Log

> Every command and metric in this file comes from actual test runs in this repository. No numbers are estimated or fabricated.

## 1. AI MVP Evaluation (Phase 4)

### Model & Quality Check Configuration
- **Species Classifier (`POST /ai/classify`)**: Pretrained `mobilenet_v3_large` (`MobileNet_V3_Large_Weights.IMAGENET1K_V2`, PyTorch/Torchvision, BSD-3-Clause licence; identifier `mobilenet_v3_large-imagenet1k-v2`).
  - Sums ImageNet-1K softmax probabilities over dog breeds (`151..268`, 118 classes) and domestic cat breeds (`281..285`, 5 classes), evaluating full-frame plus left/right horizontal crops (for images `>= 120x80`) to support `dog`, `cat`, `both`, and `neither`.
  - Full-frame single-species threshold `>= 0.35`; dual-species threshold (`both`) when full frame `>= 0.25` for both or left/right max crop `>= 0.45` for both.
- **Image Quality Checker (`POST /ai/image-quality`)**: OpenCV Laplacian variance blur check, mean luminance brightness check, and Pillow/size integrity validation (`blur_threshold = 60.0`, `min_brightness = 40.0`, `max_brightness = 240.0`, `min_dimension = 80` px, `max_image_bytes = 5 MB`, allowed formats `JPEG`, `PNG`, `WEBP`).

### Held-Out Evaluation Datasets & Licences
- **Oxford-IIIT Pet Dataset** (`CC BY-SA 4.0`): held-out `test` split (`target_types="binary-category"`), deterministically shuffled (`random.Random(42)`) across all breeds (`50` dog photos, `50` cat photos).
- **CIFAR-10** (`MIT`): held-out `test` split (`train=False`), non-animal vehicle classes (`0=airplane`, `1=automobile`, `8=ship`, `9=truck`), `50` samples resized to `224x224` as `neither` negatives.
- **Image Quality Subset**: `30` held-out pet images (`15` dog + `15` cat), tested clean, blurred (`ImageFilter.GaussianBlur(radius=6)`), and darkened (`ImageEnhance.Brightness(...).enhance(0.15)`).

### Evaluation Command
```powershell
Set-Location ai-service
$env:TMP = "$PWD\.cache\tmp"
$env:TEMP = "$PWD\.cache\tmp"
$env:TORCH_HOME = "$PWD\model_weights"
.\.venv\Scripts\python.exe -m app.eval.evaluate_mvp
```

### Observed Classification Results (150 Held-Out Samples: 50 `dog`, 50 `cat`, 50 `neither`)
- **Overall Accuracy**: `0.9133` (`91.33%`)
- **Macro F1**: `0.9106`

| Class | Precision | Recall | F1 | Support |
| --- | ---: | ---: | ---: | ---: |
| `dog` | 0.9615 | 1.0000 | 0.9804 | 50 |
| `cat` | 1.0000 | 0.7400 | 0.8506 | 50 |
| `neither` | 0.8197 | 1.0000 | 0.9009 | 50 |

**Confusion Matrix** (rows = true label `[dog, cat, neither]`, columns = predicted label `[dog, cat, neither]`):

| True \ Pred | `dog` | `cat` | `neither` |
| --- | ---: | ---: | ---: |
| `dog` | 50 | 0 | 0 |
| `cat` | 2 | 37 | 11 |
| `neither` | 0 | 0 | 50 |

**Error analysis**: ImageNet-1K contains 118 dog classes (`151..268`) versus only 5 domestic cat classes (`281..285`). Under the `0.35` threshold without shelter fine-tuning, 11 cat photos (such as breeds less represented among those 5 classes) scored below `0.35` and fell back to `neither`, and 2 scored closer to dog classes. Because AI predictions are advisory only in PawConnect, uploaders confirm or override the suggested species in the listing wizard.

### Observed Image Quality Results (30 Clean + 30 Blurred + 30 Darkened)
- **Clean held-out pet images accepted**: `29 / 30` (`1` naturally low-detail/soft real photo flagged)
- **Gaussian-blurred pet images flagged**: `30 / 30` (`100%`)
- **Under-exposed/darkened pet images flagged**: `30 / 30` (`100%`)

## 2. Visual Embedding Retrieval Evaluation (Phase 7)

### Embedding Model & Storage
- **Default Visual Feature Model (`POST /ai/embeddings`, `EMBEDDING_MODEL=dinov2-small`)**: `vit_small_patch14_dinov2` / `facebook/dinov2-small` (`timm`, Apache-2.0 licence, 384-dim L2-normalized CLS embedding, identifier `dinov2-small`, version `v1`).
- **Low-Memory Option (`EMBEDDING_MODEL=mobilenet-v3-large`)**: 960-dim pooled features from `mobilenet_v3_large` (BSD-3-Clause), sharing the classifier weights (~314.5 MB RSS total) for constrained 512 MB hosts.
- **Storage & Same-Model Guard**: `animal_embeddings` PostgreSQL table (`DOUBLE PRECISION[]`, L2-normalized, storing `embedding_model` and `embedding_version`). FastAPI `/ai/match` and `/ai/duplicates` plus Express services reject mixed-model comparisons with HTTP `409 Conflict` until `backend/scripts/reembed_images.js` re-embeds images.

### Evaluation Command (`Oxford-IIIT Pet Dataset`, `CC BY-SA 4.0`, 100 held-out `test` images)
```powershell
Set-Location ai-service
$env:TMP = "$PWD\.cache\tmp"
$env:TEMP = "$PWD\.cache\tmp"
$env:TORCH_HOME = "$PWD\model_weights"
$env:HF_HOME = "$PWD\model_weights\hf_cache"
.\.venv\Scripts\python.exe -m app.eval.evaluate_embeddings
```

### Observed Retrieval Metrics (`dinov2-small` default vs. prior `mobilenet_v3_large`, `gallery_size = 100`)
- **Same-Animal Re-Sighting Retrieval** (100 queries with 85% crop + 1.12x brightness + horizontal flip, `gallery_size = 100`):
  - **`dinov2-small` (new default):** Recall@1 = `1.0000` (`100%`), Recall@5 = `1.0000` (`100%`), MRR = `1.0000`
  - **`mobilenet_v3_large-embed-v1` (prior baseline):** Recall@1 = `1.0000` (`100%`), Recall@5 = `1.0000` (`100%`), MRR = `1.0000`
- **Same-Breed Visual Neighbor Retrieval** (92 leave-one-out breed queries across breeds with `>= 2` held-out samples, `gallery_size = 100`):
  - **`dinov2-small` (new default):** **Precision@1 = `0.8152` (`81.52%`)**, **Precision@5 = `0.4978` (`49.78%`)**, **Recall@5 (capped) = `0.8324` (`83.24%`)**
  - **`mobilenet_v3_large-embed-v1` (prior baseline):** Precision@1 = `0.7283` (`72.83%`), Precision@5 = `0.4674` (`46.74%`), Recall@5 (capped) = `0.7987` (`79.87%`)

### Different-Photo Same-Individual Matching: MobileNetV3-Large vs. DINOv2-Small (Task 1)
- **Dataset**: **DogFaceNet** (`DogFaceNet_224resized.zip`, Zenodo DOI `10.5281/zenodo.12578449`, **CC-BY-4.0**), held-out `classes_test.txt` individuals (`139` queries against a `gallery_size = 139`, where each gallery photo is a **genuinely different photograph** of that individual dog). **Scope note:** DogFaceNet consists of **face-only crops of dogs** (not full-body scenes or cats).
- **Custom Pet Photos Support**: `python -m app.eval.compare_embeddings --custom-dir <folder>` evaluates and reports user-provided dog/cat multi-photo folders completely separately from DogFaceNet.

| Model | Licence | Dim | Recall@1 (`gallery_size=139`) | Recall@5 (`gallery_size=139`) | MRR (`gallery_size=139`) | Avg CPU Inference | Warm Load | Standalone RSS Memory | Model Weight Size (HF Cache) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `mobilenet_v3_large-imagenet1k-v2` | BSD-3-Clause | 960 | `0.7770` (`77.70%`) | `0.9137` (`91.37%`) | `0.8388` | `73.08 ms` | `6,414.1 ms` | `314.50 MB` | `21.11 MB` |
| `vit_small_patch14_dinov2` (`facebook/dinov2-small`) | Apache-2.0 | 384 | `0.8921` (`89.21%`) | `0.9496` (`94.96%`) | `0.9219` | `108.55 ms` (cold run) / `112.70 ms` (warm run) | `4,564.1 ms` | `399.38 MB` (warm) / `420.29 MB` (cold) | `84.15 MB` (`252.54 MB` HF cache dir) |

- **Operational & Free-Tier Trade-off Note**: `DINOv2-Small` outperforms `MobileNetV3-Large` by **`+11.51%` Recall@1** on different face photos of the same dog, uses smaller 384-dim vectors, and loads slightly faster offline (`4.56 s` vs `6.41 s`). However, loading DINOv2 standalone already uses `399.38–420.29 MB` RSS, and keeping both `MobileNetV3` (for `/ai/classify`) + `DINOv2` in one process pushes memory close to or above the `512 MB` RAM limit of free-tier web containers (Render/Railway/Koyeb), whereas `MobileNetV3` alone uses `314.50 MB` RSS (`21.11 MB` on disk) and powers both classification and embeddings simultaneously.

## 3. Automated Test Suites (Run Logs)

Detailed pass counts are updated as each phase verification completes (see phase reports and `docs/PROGRESS_REPORT.md`):
- `ai-service`: `.\.venv\Scripts\python.exe -m pytest -v` (security token guard, blur/dark/clean quality checks, spoofed bytes rejection, schema/classifier check, health check)
- `backend`: `npm test` (Vitest + Supertest integration suite covering health, auth/RBAC, listings/MinIO/Geo discovery, admin moderation, adoption workflows, basic rescue reports, and AI proxy + fallback when AI is unreachable)
- `frontend`: `npm test` and `npm run build` (Vitest + Testing Library component/wizard tests and production Vite build)
