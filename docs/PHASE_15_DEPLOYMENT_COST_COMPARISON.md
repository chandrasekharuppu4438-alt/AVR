# AJA Real Estate (`ajarealventures`) — Phase 15 Backend Hosting & Cost Comparison

**Premise:** Firebase Hosting (`ajarealventures.web.app`) remains on **Firebase Spark Free Plan** for the React + Vite SPA, Cloud Firestore `(default)`, and Firebase Auth. Because Spark cannot host Cloud Functions / server-side Admin SDK code, the Node.js + TypeScript financial backend is hosted independently.

---

## 1. Hosting Options Comparison

| Dimension | **Google Cloud Run** *(Recommended for Production)* | **Render (Web Service)** *(Good Staging / Early Option)* | **Railway / Fly.io** *(Alternative Containers)* | **Firebase Cloud Functions (Blaze)** *(Deferred)* |
|---|---|---|---|---|
| **Spark Compatibility** | Independent GCP billing or free tier (does **not** require upgrading `ajarealventures` Hosting to Blaze if run in separate GCP project or linked via service account) | 100% independent of Firebase Spark; connects via Firebase service account env var | 100% independent of Firebase Spark | **Requires upgrading `ajarealventures` to Blaze** (violates current Spark-only constraint) |
| **Free / Starter Cost** | **Free tier:** 2M requests/mo, 360k vCPU-sec, 180k GiB-sec/mo (~₹0 at low traffic; scales to ~₹400–₹1,500/mo on growth) | **Free tier:** Spins down after 15 min idle (30–50s cold start). **Starter:** \$7/mo (~₹600/mo) always-on | **Trial / Hobby:** \$5/mo (~₹425/mo) usage-based | Pay-as-you-go Blaze; requires Cloud Build + Artifact Registry |
| **Cold Start & Latency** | ~0.5–1.5s on Node.js (`min-instances=0`), or 0ms with `min-instances=1` | 30–50s on Free tier; 0ms on \$7/mo Starter | ~1–2s or always-on (\$5/mo) | 1–3s cold start (Gen 2 runs on Cloud Run underneath) |
| **Security & Secrets** | **Best:** Workload Identity / ADC (zero JSON key files needed if same GCP org) + GCP Secret Manager + VPC/IAM | Encrypted env vars in Render Dashboard; requires scoped service-account credentials in env | Encrypted env vars; requires scoped service-account credentials | GCP IAM + Secret Manager |
| **Deployment Complexity** | Low–Medium (`Dockerfile` + `gcloud run deploy` or GitHub Actions) | **Lowest** (Git push auto-deploy from `main`/branch, zero GCP CLI setup) | Low (`Dockerfile` or Nixpacks auto-deploy) | Medium (`firebase deploy --only functions`) |
| **Operational Fit for AJA** | Best long-term security, regional `asia-south1` (Mumbai) low latency to Firestore | Fastest zero-GCP-billing-card prototype/staging deployment | Good container alternative, no native GCP ADC | Not viable while keeping `ajarealventures` on Spark |

---

## 2. Recommendation

1. **Staging / Early Integration Testing:** **Render (Free or \$7/mo Starter)** or **Cloud Run Free Tier** — keeps `ajarealventures` strictly on Firebase Spark Free, requires minimal ops, and lets us validate `/api/v1/*` against `ajarealventures` Firestore.
2. **Production Financial Go-Live:** **Google Cloud Run (`asia-south1` Mumbai)** with **GCP Secret Manager**, strict CORS (`https://ajarealventures.web.app`), and least-privilege IAM (`roles/datastore.user` + `roles/firebaseauth.viewer`).
