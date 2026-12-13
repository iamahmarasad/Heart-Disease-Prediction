from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Literal
import joblib
import pandas as pd
from pathlib import Path

# File paths
BASE_DIR = Path(__file__).resolve().parent

# Load ML model and threshold
ml_model = joblib.load(BASE_DIR / "Heart_disease.pkl")
threshold = float(joblib.load(BASE_DIR / "best_threshold.pkl"))

# FastAPI app
app = FastAPI()

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)


# Home route
@app.get("/")
def greet():
    return {
        "Welcome": "Heart Disease Checker!"
    }


# Input validation
class HeartDiseaseApp(BaseModel):

    Age: int = Field(ge=1, le=120)

    Sex: Literal["M", "F"]

    ChestPainType: Literal["TA", "ATA", "NAP", "ASY"]

    RestingBP: int = Field(ge=50, le=250)

    Cholesterol: int = Field(ge=0, le=700)

    FastingBS: Literal[0, 1]

    RestingECG: Literal["Normal", "ST", "LVH"]

    MaxHR: int = Field(ge=50, le=220)

    ExerciseAngina: Literal["Y", "N"]

    Oldpeak: float = Field(ge=-5, le=10)

    ST_Slope: Literal["Up", "Flat", "Down"]


# Prediction route
@app.post("/predict")
def predict_heart(data: HeartDiseaseApp):

    # Convert user input into DataFrame
    input_data = pd.DataFrame([data.model_dump()])

    # Predict probability
    probability = float(
        ml_model.predict_proba(input_data)[0, 1]
    )

    # Apply custom threshold
    prediction = int(probability >= threshold)

    # Return result
    return {
        "default_probability": probability,
        "default_prediction": prediction,
        "threshold": threshold,
        "result": (
            "Heart Disease Detected"
            if prediction == 1
            else "No Heart Disease Detected"
        )
    }