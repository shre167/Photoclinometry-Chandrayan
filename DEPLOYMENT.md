# MoonTrace Deployment Guide

## Backend Deployment (Render)

### Setup on Render

1. **Connect your GitHub repository**
   - Go to [render.com](https://render.com) and sign in
   - Click "New +" → "Web Service"
   - Select your GitHub repo `Photoclinometry-Chandrayan`

2. **Configure the service**
   - **Name**: `moontrace-backend`
   - **Environment**: Python 3.11
   - **Region**: Oregon (or your preferred region)
   - **Plan**: Standard (or Free for testing)
   - **Build Command**: `pip install -r backend/requirements.txt`
   - **Start Command**: `cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT`

3. **Environment Variables** (optional)
   - Add any custom env vars if needed
   - Render automatically sets `PORT` env var

4. **Deploy**
   - Click "Create Web Service"
   - Render will auto-deploy when you push to main
   - Your backend will be live at: `https://moontrace-backend.onrender.com`

### Manual Deployment Alternative (using render.yaml)

1. Push the `render.yaml` file to your repo
2. Connect your GitHub on Render
3. Render will auto-detect and use the `render.yaml` config

---

## Frontend Deployment (Vercel)

### Setup on Vercel

1. **Connect your GitHub repository**
   - Go to [vercel.com](https://vercel.com) and sign in
   - Click "Add New..." → "Project"
   - Select your GitHub repo `Photoclinometry-Chandrayan`

2. **Configure the project**
   - **Framework Preset**: Vite
   - **Root Directory**: `frontend` (or leave blank and Vercel will auto-detect)
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`

3. **Environment Variables**
   - Add `VITE_API_URL` = `https://moontrace-backend.onrender.com`
   - Or use the `.env.production` file already in the repo

4. **Deploy**
   - Click "Deploy"
   - Vercel will auto-deploy when you push to main
   - Your frontend will be live at: `https://moontrace-frontend.vercel.app`

---

## Configuration Files Created

- **`render.yaml`**: Render deployment config (optional, for declarative setup)
- **`vercel.json`**: Vercel deployment config
- **`.env.production`**: Production environment variables
- **`backend/run.py`**: Render-compatible entry point
- **`frontend/src/api.js`**: Updated to use `VITE_API_URL` env var
- **`backend/app/main.py`**: Updated CORS to allow Vercel frontend

---

## Post-Deployment

### Test the deployment
```bash
# Frontend
curl https://moontrace-frontend.vercel.app

# Backend
curl https://moontrace-backend.onrender.com/api/health
```

### Update CORS if needed
Edit `backend/app/main.py` and add your custom domain:
```python
cors_origins = [
    "https://your-custom-domain.com",
    "https://moontrace-frontend.vercel.app",
]
```

### Monitor deployments
- **Render**: Go to dashboard → Select service → View logs
- **Vercel**: Go to dashboard → Select project → Deployments tab

---

## Troubleshooting

### "Backend not reachable" error on frontend
- Check that backend is deployed and running on Render
- Verify `VITE_API_URL` is correct in frontend env vars
- Check CORS settings in `backend/app/main.py`

### Large file upload errors
- Increase `MAX_UPLOAD_MB` in `backend/app/main.py`
- Render/Vercel have file upload limits (100MB default)

### Cold start delays
- Free tier has cold starts (~30s). Upgrade to Standard for instant starts
- Keep-alive requests help prevent cold starts

---

## Git Push to Deploy

Both services auto-deploy on push to `main`:
```bash
git add .
git commit -m "deployment: Add Render + Vercel configs"
git push origin main
```

Render and Vercel will automatically:
1. Pull the latest code
2. Build the project
3. Deploy to their servers

You're done! 🚀
