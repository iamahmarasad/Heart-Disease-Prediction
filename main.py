from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Literal
from contextlib import asynccontextmanager
import joblib
import pandas as pd


ml_model = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    ml_model["model"] = joblib.load("Heart_disease.pkl")
    ml_model["threshold"] = float(joblib.load("best_threshold.pkl"))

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
    return {"Welcome": "Heart Disease Checker!"}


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
def predict_heart(data: HeartDiseaseApp):

    input_data = pd.DataFrame([data.model_dump()])

    probability = float(
        ml_model["model"].predict_proba(input_data)[0, 1]
    )

    threshold = ml_model["threshold"]

    prediction = int(probability >= threshold)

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