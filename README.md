# WhatsApp-Style WebRTC Video Calling App

A lightweight, production-grade video calling web app modeled after WhatsApp Video Calling, built using **native browser WebRTC (`RTCPeerConnection`)** and **Firebase Firestore** for signaling and real-time state — with **zero third-party video calling SDKs** (no Twilio, Agora, or Daily.co).

![WhatsApp Video Call Preview](public/vite.svg)

---

## Features

- **Zero Third-Party Calling SDKs:** Direct peer-to-peer audio and video transmission via native W3C WebRTC APIs (`RTCPeerConnection`, `MediaStream`, `RTCRtpSender`).
- **1080p FHD & 720p HD Progressive Negotiation:** Automatically queries 1080p Full HD at 30 FPS, gracefully stepping down to 720p or standard definitions depending on device hardware.
- **Bitrate Boost:** Dynamically tunes `RTCRtpSender` encoding parameters to deliver up to **3.5 Mbps** crystal-clear video.
- **WhatsApp-Style Picture-in-Picture (PiP) Swapping:**
  - Tapping the floating PiP window or dock button instantly swaps between primary and secondary streams.
  - Smooth corner snapping (Top-Right, Top-Left, Bottom-Right, Bottom-Left) with fluid drag-and-drop.
  - Robust Pointer Events API ensuring touch taps never get misclassified as drag gestures on mobile.
- **Camera Orientation & Mirror Intelligence:**
  - **Front Selfie Camera:** Automatically mirrored (`scale-x-[-1]`) for intuitive selfie movements.
  - **Rear Room Camera:** Displayed in natural orientation (un-mirrored), preserving real-world spatial fidelity (doors, objects, and text on the left stay on the left).
  - **Manual Mirror Toggle:** Dedicated button to switch between Mirrored and Natural orientation on demand.
- **Native Screen Sharing:** Seamlessly share windows, tabs, or full displays on desktop using `getDisplayMedia()` without interrupting the active call.
- **Live Technical Stats Popover:** Real-time resolution metrics (e.g., 1080p FHD), connection status, frame rates, and audio processing indicators.
- **Audio Processing:** Echo cancellation, background noise suppression, and auto gain control.
- **Firebase Authentication & Firestore Signaling:** User authentication, online presence tracking with heartbeat monitoring, call offers, answers, and ICE candidate exchanges.

---

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Lucide Icons
- **WebRTC:** Native Browser `RTCPeerConnection`, `navigator.mediaDevices`
- **Backend / Signaling:** Firebase Auth, Cloud Firestore
- **Security:** HTTPS via `@vitejs/plugin-basic-ssl` for local mobile testing

---

## Project Structure

```text
├── src/
│   ├── components/       # UI modals, incoming call dialogs, protected routes
│   ├── context/          # AuthContext for Firebase session management
│   ├── hooks/            # Presence and incoming call listeners
│   ├── lib/
│   │   ├── firebase.js   # Firebase SDK initialization
│   │   ├── signaling.js  # WebRTC SDP offer/answer & ICE candidate handling in Firestore
│   │   ├── webrtc.js     # RTCPeerConnection factory, bitrate tuning & media capture
│   │   └── callHistory.js# Local call log tracking
│   ├── pages/
│   │   ├── Call.jsx      # Core video calling interface & PiP layout
│   │   ├── Contacts.jsx  # Contact list, presence indicators & dialer
│   │   └── Login.jsx     # Firebase auth sign-in / registration
│   ├── App.jsx           # Routing & layout setup
│   └── main.jsx          # App entry point
├── firestore.rules       # Security rules for Firestore signaling collections
├── vite.config.js        # Vite config with HTTPS enabled for mobile LAN testing
└── package.json
```

---

## Getting Started

### 1. Prerequisites
- Node.js 18+ and npm
- A Firebase project with Firestore and Authentication (Email/Password) enabled

### 2. Clone and Install Dependencies
```bash
git clone https://github.com/ruthwik-eng/<repo-name>.git
cd <repo-name>
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your Firebase credentials:
```bash
cp .env.example .env
```

Edit `.env`:
```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

### 4. Deploy Firestore Rules
Deploy the included [`firestore.rules`](firestore.rules) to your Firebase project to secure call signaling and user presence documents.

### 5. Run Development Server
```bash
npm run dev
```

The app will be available on:
- **Local:** `https://localhost:5173/`
- **Network (for phone testing):** `https://<YOUR_LOCAL_IP>:5173/`

> **Note on Mobile Testing:** Browsers require HTTPS or localhost to access camera and microphone hardware (`getUserMedia`). The built-in Vite basic SSL plugin allows devices on the same Wi-Fi network to test video calling securely over local HTTPS.

---

## License
MIT
