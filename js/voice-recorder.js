(() => {
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function formatMultiline(text) {
    return escapeHtml(text).replace(/\n/g, "<br>");
  }

  function formatDuration(ms) {
    const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = String(reader.result || "");
        const base64 = result.includes(",") ? result.split(",")[1] : result;
        resolve(base64);
      };
      reader.onerror = () => reject(new Error("오디오 변환에 실패했습니다."));
      reader.readAsDataURL(blob);
    });
  }

  function normalizeVoiceNote(raw = {}) {
    return {
      id: raw.id || "",
      title: String(raw.title || "").trim(),
      examType: String(raw.examType || "심층면접").trim() || "심층면접",
      transcript: String(raw.transcript || "").trim(),
      durationMs: Number(raw.durationMs) || 0,
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: raw.updatedAt || new Date().toISOString(),
    };
  }

  function renderVoiceNoteList(container, notes, emptyMessage) {
    if (!container) return;

    if (!notes.length) {
      container.innerHTML = `<div class="empty-state">${escapeHtml(emptyMessage)}</div>`;
      return;
    }

    container.innerHTML = "";
    notes.forEach((note) => {
      const card = document.createElement("article");
      card.className = "record-card";
      card.innerHTML = `
        <div class="record-meta">
          <span class="record-badge">${escapeHtml(note.examType)}</span>
          <span class="record-badge">${formatDuration(note.durationMs)}</span>
          <span class="record-badge">${escapeHtml(new Date(note.createdAt).toLocaleString("ko-KR"))}</span>
        </div>
        <h4>${escapeHtml(note.title)}</h4>
        <p>${formatMultiline(note.transcript.slice(0, 180))}${note.transcript.length > 180 ? "..." : ""}</p>
        <div class="record-actions">
          <button class="secondary-btn" data-action="load-voice-note" data-id="${escapeHtml(note.id)}">불러오기</button>
          <button class="secondary-btn" data-action="send-voice-note-ai" data-id="${escapeHtml(note.id)}">AI 첨삭</button>
          <button class="secondary-btn" data-action="delete-voice-note" data-id="${escapeHtml(note.id)}">삭제</button>
        </div>
      `;
      container.appendChild(card);
    });
  }

  function createRecorderController(options = {}) {
    const {
      onStatus,
      onTimer,
      onLevel,
      onLiveTranscript,
    } = options;

    let mediaStream = null;
    let mediaRecorder = null;
    let recognition = null;
    let chunks = [];
    let audioBlob = null;
    let audioUrl = null;
    let startedAt = 0;
    let elapsedMs = 0;
    let timerId = null;
    let status = "idle";
    let audioContext = null;
    let analyser = null;
    let sourceNode = null;
    let levelRaf = null;

    function setStatus(nextStatus, message) {
      status = nextStatus;
      if (onStatus) onStatus(status, message || "");
    }

    function clearTimer() {
      if (timerId) {
        window.clearInterval(timerId);
        timerId = null;
      }
    }

    function stopLevelMonitor() {
      if (levelRaf) {
        window.cancelAnimationFrame(levelRaf);
        levelRaf = null;
      }
      if (sourceNode) {
        try { sourceNode.disconnect(); } catch (error) { /* ignore */ }
        sourceNode = null;
      }
      analyser = null;
      if (audioContext) {
        try { audioContext.close(); } catch (error) { /* ignore */ }
        audioContext = null;
      }
      if (onLevel) onLevel(0);
    }

    function startLevelMonitor(stream) {
      stopLevelMonitor();
      if (!onLevel) return;

      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;

      try {
        audioContext = new AudioContextClass();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;
        sourceNode = audioContext.createMediaStreamSource(stream);
        sourceNode.connect(analyser);

        const samples = new Uint8Array(analyser.fftSize);
        const tickLevel = () => {
          if (!analyser) return;
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (let i = 0; i < samples.length; i += 1) {
            const value = (samples[i] - 128) / 128;
            sum += value * value;
          }
          const rms = Math.sqrt(sum / samples.length);
          const level = Math.min(1, rms * 3.4);
          onLevel(level);
          levelRaf = window.requestAnimationFrame(tickLevel);
        };

        if (audioContext.state === "suspended") {
          audioContext.resume().catch(() => {});
        }
        tickLevel();
      } catch (error) {
        stopLevelMonitor();
      }
    }

    function tick() {
      const current = Date.now() - startedAt + elapsedMs;
      if (onTimer) onTimer(current);
    }

    function stopRecognition() {
      if (!recognition) return;
      try {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.stop();
      } catch (error) {
        // ignore
      }
      recognition = null;
    }

    function startRecognition(enabled) {
      stopRecognition();
      if (!enabled) return;

      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        if (onLiveTranscript) {
          onLiveTranscript("", "이 브라우저는 실시간 받아쓰기를 지원하지 않습니다. 녹음 후 Gemini 변환을 사용하세요.");
        }
        return;
      }

      recognition = new SpeechRecognition();
      recognition.lang = "ko-KR";
      recognition.continuous = true;
      recognition.interimResults = true;

      let finalTranscript = "";
      recognition.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result.isFinal) finalTranscript += `${result[0].transcript} `;
          else interim += result[0].transcript;
        }
        if (onLiveTranscript) onLiveTranscript(`${finalTranscript}${interim}`.trim(), "");
      };

      recognition.onerror = () => {
        if (onLiveTranscript) onLiveTranscript("", "실시간 받아쓰기 중 오류가 발생했습니다.");
      };

      recognition.onend = () => {
        if (status === "recording" && recognition) {
          try {
            recognition.start();
          } catch (error) {
            // ignore restart race
          }
        }
      };

      try {
        recognition.start();
      } catch (error) {
        if (onLiveTranscript) onLiveTranscript("", "실시간 받아쓰기를 시작하지 못했습니다.");
      }
    }

    async function start({ liveStt = true } = {}) {
      if (status === "recording") return;

      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw new Error("이 브라우저는 음성 녹음을 지원하지 않습니다.");
      }

      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      audioBlob = null;
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        audioUrl = null;
      }

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : (MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "");

      mediaRecorder = mimeType ? new MediaRecorder(mediaStream, { mimeType }) : new MediaRecorder(mediaStream);
      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunks.push(event.data);
      };
      mediaRecorder.onstop = () => {
        audioBlob = new Blob(chunks, { type: mediaRecorder.mimeType || "audio/webm" });
        audioUrl = URL.createObjectURL(audioBlob);
        mediaStream.getTracks().forEach((track) => track.stop());
        mediaStream = null;
        setStatus("stopped", "녹음이 완료되었습니다.");
      };

      mediaRecorder.start(250);
      startedAt = Date.now();
      clearTimer();
      timerId = window.setInterval(tick, 200);
      tick();
      startLevelMonitor(mediaStream);
      startRecognition(liveStt);
      setStatus("recording", "녹음 중...");
    }

    function stop() {
      if (status !== "recording" || !mediaRecorder) return;
      elapsedMs += Date.now() - startedAt;
      clearTimer();
      stopRecognition();
      stopLevelMonitor();
      if (mediaRecorder.state !== "inactive") mediaRecorder.stop();
      else setStatus("stopped", "녹음이 완료되었습니다.");
    }

    function reset() {
      stopRecognition();
      stopLevelMonitor();
      clearTimer();
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        try { mediaRecorder.stop(); } catch (error) { /* ignore */ }
      }
      if (mediaStream) {
        mediaStream.getTracks().forEach((track) => track.stop());
        mediaStream = null;
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        audioUrl = null;
      }
      mediaRecorder = null;
      chunks = [];
      audioBlob = null;
      startedAt = 0;
      elapsedMs = 0;
      if (onTimer) onTimer(0);
      setStatus("idle", "대기 중");
    }

    function getAudio() {
      return {
        blob: audioBlob,
        url: audioUrl,
        mimeType: audioBlob?.type || "audio/webm",
        durationMs: elapsedMs,
        status,
      };
    }

    async function toBase64Payload() {
      if (!audioBlob) throw new Error("변환할 녹음이 없습니다. 먼저 녹음을 완료해주세요.");
      const base64 = await blobToBase64(audioBlob);
      return {
        mimeType: audioBlob.type || "audio/webm",
        base64,
        durationMs: elapsedMs,
      };
    }

    return {
      start,
      stop,
      reset,
      getAudio,
      toBase64Payload,
    };
  }

  window.VoiceRecorder = {
    formatDuration,
    normalizeVoiceNote,
    renderVoiceNoteList,
    createRecorderController,
    blobToBase64,
  };
})();
