from fastapi import FastAPI, Request
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from llm import chat_llm, check_role_availability

app = FastAPI()

# Allow all CORS (for development)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Schema for chat messages
class ChatRequest(BaseModel):
    messages: list

@app.post("/chat")
def chat_endpoint(data: ChatRequest):
    response = chat_llm(data.messages)
    return {"response": response}

@app.get("/validate-role")
def validate_role(role: str):
    is_valid = check_role_availability(role)
    return {"valid": is_valid}
