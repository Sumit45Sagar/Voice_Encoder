import { useRef, useState, useEffect } from "react";

const DEEPGRAM_URL =
  "wss://api.deepgram.com/v1/listen?model=nova-2&encoding=linear16&sample_rate=16000&interim_results=true";

export default function App() {
  const socketRef = useRef(null);
  const audioContextRef = useRef(null);
  const processorRef = useRef(null);
  const sourceRef = useRef(null);
  const streamRef = useRef(null);
  const transcriptEndRef = useRef(null); 

  const [recording, setRecording] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [finalText, setFinalText] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Idle");

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [finalText, interimText]);

  const startRecording = async () => {
    if (recording) return;
    setError("");
    setStatus("Requesting mic...");

    try {
      const apiKey = import.meta.env.VITE_DEEPGRAM_API_KEY;
      if (!apiKey) {
        setError("Missing API Key. Check VITE_DEEPGRAM_API_KEY.");
        setStatus("Config Error");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      audioContextRef.current = new AudioContext({ sampleRate: 16000 });
      sourceRef.current =
        audioContextRef.current.createMediaStreamSource(stream);


      processorRef.current =
        audioContextRef.current.createScriptProcessor(4096, 1, 1);

      socketRef.current = new WebSocket(DEEPGRAM_URL, ["token", apiKey]);

      socketRef.current.onopen = () => {
        setStatus("Listening");
        setRecording(true);
      };

      socketRef.current.onerror = () => {
        setError("WebSocket connection failed.");
        setStatus("Connection Error");
      };

      socketRef.current.onclose = () => {
        setStatus("Idle");
        setRecording(false);
      };

      socketRef.current.onmessage = (msg) => {
        const data = JSON.parse(msg.data);
        const transcript = data.channel?.alternatives[0]?.transcript;

        if (!transcript) return;

        if (data.is_final) {
          setFinalText((prev) => prev + transcript + " ");
          setInterimText("");
        } else {
          setInterimText(transcript);
        }
      };

      processorRef.current.onaudioprocess = (e) => {
        if (socketRef.current?.readyState === WebSocket.OPEN) {
          const input = e.inputBuffer.getChannelData(0);
          const buffer = new ArrayBuffer(input.length * 2);
          const view = new DataView(buffer);

          let offset = 0;
          for (let i = 0; i < input.length; i++, offset += 2) {
            let sample = Math.max(-1, Math.min(1, input[i]));
            view.setInt16(
              offset,
              sample < 0 ? sample * 0x8000 : sample * 0x7fff,
              true
            );
          }
          socketRef.current.send(buffer);
        }
      };

      sourceRef.current.connect(processorRef.current);
      processorRef.current.connect(audioContextRef.current.destination);
    } catch (err) {
      console.error(err);
      setError("Microphone access denied.");
      setStatus("Access Error");
      setRecording(false);
    }
  };

  const stopRecording = () => {
    processorRef.current?.disconnect();
    sourceRef.current?.disconnect();
    audioContextRef.current?.close();
    socketRef.current?.close();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    
    setTimeout(() => {
      setInterimText("");
      setStatus("Idle");
      setRecording(false);
    }, 500);
  };

  const copyToClipboard = () => {
    if (finalText) {
      navigator.clipboard.writeText(finalText);
    }
  };

  const clearTranscript = () => {
    setFinalText("");
    setInterimText("");
  };

  return (
    <div className="app-container">
      <div className="glass-card">
        <div className="header">
          <div className="logo-group">
            <div className={`status-indicator ${status.toLowerCase().replace(' ', '-')}`}></div>
            <div>
              <h1>Exalogic Consulting</h1>
              <p className="subtitle">Real-time Transcription</p>
            </div>
          </div>
          <div className="status-badge">{status}</div>
        </div>

        
        <div className={`visualizer ${recording ? "active" : ""}`}>
          <div className="bar"></div>
          <div className="bar"></div>
          <div className="bar"></div>
          <div className="bar"></div>
          <div className="bar"></div>
        </div>

        <div className="controls">
          <button
            className={`action-btn ${recording ? "stop-btn" : "start-btn"}`}
            onClick={recording ? stopRecording : startRecording}
          >
            {recording ? (
              <>
                <span className="icon">■</span> Stop Session
              </>
            ) : (
              <>
                <span className="icon">●</span> Start Session
              </>
            )}
          </button>
        </div>

        
        {error && <div className="error-banner">{error}</div>}

        
        <div className="transcript-wrapper">
          <div className="transcript-header">
            <span>TRANSCRIPT</span>
            <div className="tools">
              <button onClick={copyToClipboard} title="Copy to Clipboard" disabled={!finalText}>
                Copy
              </button>
              <button onClick={clearTranscript} title="Clear Transcript">
                Clear
              </button>
            </div>
          </div>
          
          <div className="transcript-box">
            {!finalText && !interimText && (
              <div className="empty-state">
                Ready to transcribe. Click "Start Session" and begin speaking.
              </div>
            )}
            <span className="final-text">{finalText}</span>
            <span className="interim-text">{interimText}</span>
            <div ref={transcriptEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
}



