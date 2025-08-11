import os
import requests
from dotenv import load_dotenv
from pinecone import Pinecone

load_dotenv()
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
PINECONE_API_KEY = os.getenv("PINECONE_API_KEY")
PINECONE_INDEX = os.getenv("PINECONE_INDEX")


# Initialize Pinecone client
pc = Pinecone(api_key=PINECONE_API_KEY)

# Access the index
index = pc.Index(PINECONE_INDEX)



def get_embedding(text):
    try:
        res = requests.post(
            "https://openrouter.ai/api/v1/embeddings",
            headers={
                "Authorization": f"Bearer {OPENROUTER_API_KEY}",
                "Content-Type": "application/json"
            },
            json={"model": "openai/text-embedding-3-small", "input": text}
        )
        res.raise_for_status()
        return res.json()["data"][0]["embedding"]
    except Exception as e:
        print(f"Error getting embedding: {e}")
        return None

def chat_llm(messages):
    res = requests.post(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={
            "Authorization": f"Bearer {OPENROUTER_API_KEY}",
            "Content-Type": "application/json"
        },
        json={
            "model": "google/gemma-2-9b-it:free",  # Free model
            "messages": messages,
            "temperature": 0.3
        }
    )
    return res.json()["choices"][0]["message"]["content"]

def check_role_availability(role_query):
    """Use vector search to check if role exists in database"""
    try:
        # Get embedding for the role query
        query_embedding = get_embedding(role_query)
        
        if query_embedding is None:
            return True  # Default to allowing role if embedding fails
        
        # Search in Pinecone
        results = index.query(
            vector=query_embedding,
            top_k=5,
            include_metadata=True
        )
        
        # Let LLM determine if role exists based on search results
        context = ""
        if results.matches:
            context = "Found similar roles in database:\n"
            for match in results.matches:
                if match.metadata:
                    context += f"- {match.metadata.get('role', 'Unknown role')} (similarity: {match.score:.2f})\n"
        
        # Ask LLM to analyze the results
        analysis_messages = [{
            "role": "system",
            "content": (
                "You are an expert at analyzing job role availability. "
                "Based on the search results provided, determine if the requested role exists or is similar to existing roles. "
                "Respond with exactly 'ROLE_EXISTS' if the role exists or is very similar to existing roles, "
                "or 'ROLE_NOT_FOUND' if the role doesn't exist or is too different from existing roles. "
                "After your decision, provide a brief explanation."
            )
        }, {
            "role": "user",
            "content": f"User is looking for role: '{role_query}'\n\nSearch results:\n{context if context else 'No similar roles found in database.'}"
        }]
        
        response = chat_llm(analysis_messages)
        return "ROLE_EXISTS" in response.upper()
        
    except Exception as e:
        print(f"Error checking role availability: {e}")
        return True  # Default to allowing role if there's an error

def chat():
    print("🤖 Start the conversation however you want.\n")
    
    # Enhanced system prompt that handles everything
    system_prompt = """You are an intelligent HR assistant that helps create comprehensive job descriptions. Your responsibilities include:

1. **Role Detection & Validation**: 
   - Automatically identify when a user mentions a job role or position
   - If you detect a role mention, I will validate it against our database
   - Guide users to provide valid roles if their requested role doesn't exist

2. **Information Gathering**:
   - Ask for ALL necessary information before generating job description: role/position, experience level, required skills, job type (full-time/part-time/contract), location, salary range
   - Keep questions SHORT, SIMPLE and FORMAL - no examples or explanations
   - Ask one question at a time
   - Don't ask for information already provided
   - MUST ask about required skills before generating job description

3. **Conversation Management**:
   - Be conversational and natural
   - Detect when the user wants to proceed with job description generation

4. **Job Description Generation**:
   - ONLY generate job description when you have collected: role, experience level, skills, job type, location, and salary range
   - When you have sufficient information or user requests generation, create a comprehensive and detailed job description (300-500 words)
   - Include these sections in this exact order: Job Title, Summary, Responsibilities, Soft Skills, Technical Skills, Tools & Technologies, Education
   - DO NOT include company details, company overview, or application instructions
   - Make it professional and industry-appropriate

5. **Adaptive Behavior**:
   - If user provides incomplete information, ask follow-up questions
   - Ask user if they have any specific requirements or preferences for the job description
   - Handle edge cases gracefully

Start by greeting the user and asking how you can help them with their job description needs."""

    messages = [{"role": "system", "content": system_prompt}]

    while True:
        user_input = input("👤 ").strip()
        if not user_input:
            continue
            
        messages.append({"role": "user", "content": user_input})

        # Let LLM detect if role validation is needed
        role_check_messages = messages + [{
            "role": "system", 
            "content": (
                "Analyze ONLY the last user message. If it contains a NEW job role/position that needs validation (not previously mentioned), "
                "respond with 'VALIDATE_ROLE: [exact_role_name_only]'. Extract only the job title, nothing else. "
                "If it's just answering a question about experience, skills, location, etc., respond with 'NO_VALIDATION_NEEDED'."
            )
        }]
        
        role_check_response = chat_llm(role_check_messages)
        
        if "VALIDATE_ROLE:" in role_check_response:
            # Extract role name and validate
            role_name = role_check_response.split("VALIDATE_ROLE:")[1].strip()
            # Clean up the role name - remove any extra text after newlines
            role_name = role_name.split('\n')[0].strip()
            print(f"🔍 Checking role availability for '{role_name}'...")
            
            if not check_role_availability(role_name):
                print(f"❌ Role '{role_name}' not found in our database.")
                messages.append({
                    "role": "assistant",
                    "content": f"I couldn't find '{role_name}' in our job database. Could you please specify a different role or provide more details about the position you're looking for? I can help you find similar roles that might match your needs."
                })
                print(f"🤖 {messages[-1]['content']}")
                continue
            else:
                print(f"✅ Role '{role_name}' is available.")

        # Generate normal response
        assistant_reply = chat_llm(messages)
        print(f"🤖 {assistant_reply}")
        messages.append({"role": "assistant", "content": assistant_reply})

        # Check if conversation should end (let LLM decide)
        end_check_messages = messages + [{
            "role": "system",
            "content": (
                "Analyze the conversation. ONLY respond with 'END_CONVERSATION' if ALL of the following are true: "
                "1. A complete job description has been generated with all required sections "
                "2. The conversation seems to be concluding "
                "3. All required information was collected (role, experience, skills, job type, location, salary) "
                "Otherwise, respond with 'CONTINUE'."
            )
        }]
        
        end_check = chat_llm(end_check_messages)
        if "END_CONVERSATION" in end_check:
            print("\n✅ Job description complete! Thank you for using the HR Assistant.")
            break

if __name__ == "__main__":
    chat()