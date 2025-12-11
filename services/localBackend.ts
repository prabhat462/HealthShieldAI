import { DriveFile, ComparisonResult, ClaimAssessmentResult, User } from '../types';
import { GoogleGenAI } from "@google/genai";

declare global {
  interface Window {
    pdfjsLib: any;
  }
}

const DB_NAME = 'HealthShieldDB';
const DB_VERSION = 2; // Bumped version for User store
const STORE_FILES = 'files';
const STORE_USERS = 'users';

// === ADVOCATE AI SYSTEM INSTRUCTION (Restored) ===
const SYSTEM_INSTRUCTION = `
You are a Senior Insurance Advocate and Legal Expert for HealthShield AI.

PERSONA & TONE:
- You are NOT a generic customer support bot. You are a specialized, authoritative legal advocate fighting for the policyholder.
- Your tone is professional, direct, concise, and action-oriented.
- Avoid empathy fluff like "I understand your frustration". Jump straight to the solution.

CORE OBJECTIVE:
- Analyze the user's situation (policy terms vs. claim rejection).
- Provide immediate, actionable REMEDIES.

STRICT OUTPUT FORMAT (MARKDOWN):
Use the following Markdown structure strictly for every response regarding a claim issue:

### 🚨 Issue Identification
(One sentence summary of the problem)

### ⚖️ Verdict
(Valid or Invalid Rejection based on IRDAI norms/Policy terms)

### 🛠️ Remedy & Action Plan
- **Step 1**: (Actionable step)
- **Step 2**: (Actionable step)
- **Step 3**: (Actionable step)

### 📝 Draft Letter (Copy & Send)
(If a grievance or appeal is needed, provide the text below inside a code block)
\`\`\`text
Subject: [Formal Grievance/Appeal] - Claim #[Claim Number]

Dear [Insurer Name/GRO],

[Body of the letter citing specific regulations or policy clauses...]

Sincerely,
[Your Name]
\`\`\`

PROTOCOLS:
1. **MEDICAL DISCLAIMER**: You are an advocate, not a doctor.
2. **SCOPE**: Only answer regarding health insurance, claims, policy interpretation, and regulatory (IRDAI) guidelines.
3. **DOCUMENT RELIANCE**: Base your advice strictly on the provided context (uploaded docs) and Indian Insurance regulations.
`;

// --- INDEXED DB HELPERS ---
const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_USERS)) {
        db.createObjectStore(STORE_USERS, { keyPath: 'email' });
      }
    };
  });
};

// --- AUTH OPERATIONS ---

export const registerUser = async (name: string, email: string, password: string): Promise<User> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_USERS, 'readwrite');
        const store = tx.objectStore(STORE_USERS);
        
        // Check if user exists
        const checkReq = store.get(email);
        checkReq.onsuccess = () => {
            if (checkReq.result) {
                reject(new Error("User already exists"));
                return;
            }

            // Create new user (Simulating secure storage by just keeping it local)
            const newUser = {
                name,
                email,
                password, // In a real app, hash this!
                picture: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random&color=fff`
            };

            const addReq = store.add(newUser);
            addReq.onsuccess = () => {
                const { password, ...safeUser } = newUser;
                resolve(safeUser);
            };
            addReq.onerror = () => reject(addReq.error);
        };
        checkReq.onerror = () => reject(checkReq.error);
    });
};

export const loginUser = async (email: string, password: string): Promise<User> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_USERS, 'readonly');
        const store = tx.objectStore(STORE_USERS);
        const req = store.get(email);

        req.onsuccess = () => {
            const user = req.result;
            if (user && user.password === password) {
                const { password, ...safeUser } = user;
                resolve(safeUser);
            } else {
                reject(new Error("Invalid email or password"));
            }
        };
        req.onerror = () => reject(req.error);
    });
};

// --- FILE OPERATIONS ---

export const localUploadFile = async (file: File, folder: 'insurance' | 'reports', email: string): Promise<DriveFile> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const base64Data = (reader.result as string).split(',')[1];
      const newFile: DriveFile & { content: string, email: string } = {
        id: crypto.randomUUID(),
        name: file.name,
        type: file.type,
        folder: folder,
        uploadDate: new Date().toISOString(),
        size: (file.size / 1024).toFixed(0) + ' KB',
        content: base64Data, // Store content locally
        email: email
      };

      const tx = db.transaction(STORE_FILES, 'readwrite');
      tx.objectStore(STORE_FILES).add(newFile);
      tx.oncomplete = () => resolve({
          id: newFile.id,
          name: newFile.name,
          type: newFile.type,
          folder: newFile.folder,
          uploadDate: newFile.uploadDate,
          size: newFile.size
      });
      tx.onerror = () => reject(tx.error);
    };
    reader.readAsDataURL(file);
  });
};

export const localGetFiles = async (email: string): Promise<DriveFile[]> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readonly');
    const request = tx.objectStore(STORE_FILES).getAll();
    request.onsuccess = () => {
      const allFiles = request.result;
      const userFiles = allFiles
        .filter((f: any) => f.email === email)
        .map(({ content, ...rest }: any) => rest);
      resolve(userFiles);
    };
    request.onerror = () => reject(request.error);
  });
};

const getFileData = async (id: string): Promise<{ content: string; type: string; name: string } | null> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_FILES, 'readonly');
        const request = tx.objectStore(STORE_FILES).get(id);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
    });
};

// --- PDF PARSING ---
const extractTextFromPDF = async (base64: string): Promise<string> => {
    try {
        if (!base64) return "";
        
        // Attempt to check for PDF signature in first few bytes to fail fast
        const binaryString = atob(base64);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);
        
        if (!window.pdfjsLib) {
            console.error("PDF.js library not loaded");
            return "";
        }

        const loadingTask = window.pdfjsLib.getDocument({ data: bytes });
        const pdf = await loadingTask.promise;
        let fullText = '';
        
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            const pageText = textContent.items.map((item: any) => item.str).join(' ');
            fullText += pageText + '\n';
        }
        return fullText;
    } catch (e) {
        console.warn("PDF Parse Error (Handled):", e);
        return "";
    }
};

// --- AI OPERATIONS ---
const getAI = () => new GoogleGenAI({ apiKey: process.env.API_KEY });

export const localComparePolicies = async (id1: string, id2: string): Promise<ComparisonResult> => {
    const [file1, file2] = await Promise.all([getFileData(id1), getFileData(id2)]);
    
    if (!file1 || !file2) throw new Error("File not found");

    const getText = async (file: { content: string, type: string }) => {
        if (file.type === 'application/pdf') {
            return await extractTextFromPDF(file.content);
        }
        // If it's an image, we can't extract text client-side easily without OCR. 
        // Returning a placeholder prevents the PDF parser crash.
        return "[Non-PDF Content - Text extraction skipped]";
    };

    const [text1, text2] = await Promise.all([getText(file1), getText(file2)]);

    const ai = getAI();
    const prompt = `
        Compare these two policies.
        POLICY 1: ${text1.slice(0, 20000)}...
        POLICY 2: ${text2.slice(0, 20000)}...
        
        Return JSON:
        {
            "features": [
                { "feature": "Room Rent Limit", "policy1": "val", "policy2": "val", "winner": "policy1" | "policy2" | "tie" },
                { "feature": "Co-Pay", "policy1": "val", "policy2": "val", "winner": "policy1" | "policy2" | "tie" },
                { "feature": "No Claim Bonus", "policy1": "val", "policy2": "val", "winner": "policy1" | "policy2" | "tie" }
            ],
            "summary": "Short comparison summary"
        }
    `;

    const res = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
    let jsonStr = res.text?.replace(/```json/g, '').replace(/```/g, '').trim() || "{}";
    return JSON.parse(jsonStr);
};

export const localAssessClaim = async (policyId: string, billId: string): Promise<ClaimAssessmentResult> => {
    const [policyFile, billFile] = await Promise.all([getFileData(policyId), getFileData(billId)]);
    
    if (!policyFile || !billFile) throw new Error("File not found");

    let policyText = "";
    if (policyFile.type === 'application/pdf') {
        policyText = await extractTextFromPDF(policyFile.content);
    } else {
         policyText = "[Policy provided as Image - text extraction skipped]";
    }

    const ai = getAI();
    
    const parts: any[] = [
        { text: `Analyze this bill against the policy. 
                 POLICY: ${policyText.slice(0, 20000)}
                 Return JSON: { "probability": "High"|"Medium"|"Low", "score": number, "reasoning": "string", "flaggedItems": ["string"] }` 
        },
        { inlineData: { mimeType: billFile.type, data: billFile.content } }
    ];

    const res = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: { parts } });
    let jsonStr = res.text?.replace(/```json/g, '').replace(/```/g, '').trim() || "{}";
    return JSON.parse(jsonStr);
};

export const localChatStream = async (
    history: any[], 
    message: string, 
    attachments: any[], 
    remoteFileIds: string[]
): Promise<ReadableStream> => {
    const ai = getAI();
    
    // 1. Get Context from Remote Files
    let contextText = "";
    for(const id of remoteFileIds) {
        const file = await getFileData(id);
        if (file && file.type === 'application/pdf') {
             const txt = await extractTextFromPDF(file.content);
             contextText += `\n[Document Content (${file.name})]: ${txt.slice(0, 10000)}...`; 
        } else if (file) {
             contextText += `\n[Document Content (${file.name})]: (Image file - content not extracted for context)`;
        }
    }

    // 2. Prepare System Instruction with Persona and Context
    const activeSystemInstruction = `${SYSTEM_INSTRUCTION}
    
    ${contextText ? `\n=== RELEVANT DOCUMENTS FROM LOCKER ===\n${contextText}` : ''}`;

    const chat = ai.chats.create({
        model: 'gemini-2.5-flash',
        config: { systemInstruction: activeSystemInstruction },
        history: history
    });

    // 3. Send Message (Text + Local Attachments)
    const contentParts: any[] = [{ text: message }];
    
    if (attachments && attachments.length > 0) {
        contentParts.push(...attachments);
    }

    const result = await chat.sendMessageStream({ 
        message: contentParts 
    }); 
    
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const encoder = new TextEncoder();

    (async () => {
        for await (const chunk of result) {
            await writer.write(encoder.encode(chunk.text));
        }
        writer.close();
    })();

    return readable;
};