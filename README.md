# PPG Heart-Rate Monitor

A web application for real-time PPG heart-rate monitoring, signal quality assessment, and machine learning inference.
The system combines a **Next.js frontend** with a **Flask backend**, enabling data collection, model training, and deployment.

---

## Prerequisites
Before you begin, ensure you have the following installed:

- Node.js v18 or higher
- npm (which comes with Node.js)
- Python v3.9 or higher
- pip (Python package manager)
- Git (for cloning the repository)

---

## Local Setup
### Backend
1. Navigate to the backend folder 
```bash
cd backend
```

2. Install dependencies
```bash
pip install -r requirements.txt
```

3. Start the Flask server
```bash
python -m flask --app app run --port 5000
```
The backend will be available at http://127.0.0.1:5000

### Frontend
1. Create .env.local in the frontend root with the FLASK_URL previously generated (FLASK_URL=http://127.0.0.1:5000)

2. Install dependencies
npm install 

3. Run the development server:
npm run dev

4. Open the app in your browser at http://localhost:3000

## Training Workflow
1. Collect labeled segments (good/bad)
Use the UI to mark segements as **good** or **bad**
2. Download labeled data
Click "**Download labeled_records.json**" in the UI, This file contains your labeled segments.
3. Save to backend
Move the file to backend/labeled_records.json
4. Train the model
Run: 
```bash
cd backend 
python train_quality_model.py
```
5. Upload model and scaler 
Use the app's upload feature to lead the trained model and scaler into the frontend for inference.

## Deployment
### Frontend: Use Vercel. 
Steps:
1. Push your frontend code to GitHub.
2. Connect the repo to Vercel.
3. Set environment variable ```FLASK_URL``` to your backend's public URL.

### Backend: Use PythonAnywhere. 
Steps:
1. Upload backend code to PythonAnywhere.
2. Configure a Flask app with ```app.py```.
3. Ensure ```labeled_records.json``` and trained models are accessible.
