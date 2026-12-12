from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel,Field
from typing import Literal
import joblib
import pandas as pd
from contextlib import asynccontextmanager



ml_model = {}
@asynccontextmanager
async def lifespan(app:FastAPI):
    ml_model['model'] = joblib.load("Heart_disease.pkl")
    ml_model['threshold'] = threshold = joblib.load("best_threshold.pkl")

    yield
    ml_model.clear()

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)

@app.get("/")
def greet():
    return {"Wellcom": "Heart Disease Checker!"}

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


@app.post("/predict")
def predict_heart(data:HeartDiseaseApp):
    input_data = pd.DataFrame([data.model_dump()])

    probabilty = ml_model["model"].predict_proba(input_data)[:,1][0]

    prediction = int(probabilty >= ml_model["threshold"])

    return {
        "default_probabilty": probabilty,
        "default_ prediction": float(prediction),
        "threshold": float(ml_model["threshold"]),
        "result": "Heart Disease Detected" if prediction == 1 else "No Heart Disease Detected"
    }