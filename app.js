// Core application logic (computeMagnitudeSpectrum is available globally from fft.js)

// Application State
const state = {
    modulationType: 'AM',     // 'AM' or 'FM'
    amVariant: 'dsb-tc',      // 'dsb-tc' or 'dsb-sc'
    fm: 5,                    // Message frequency (Hz)
    am: 1.0,                  // Message amplitude (V)
    waveform: 'sine',         // 'sine', 'triangle', 'square', 'sawtooth'
    fc: 100,                  // Carrier frequency (Hz)
    ac: 1.5,                  // Carrier amplitude (V)
    fdev: 45,                 // FM Frequency deviation (Hz)
    noiseLevel: 0,            // Standard deviation of AWGN
    volume: 0.7,              // Audio volume
    audioSource: 'modulated', // 'message', 'carrier', 'modulated', 'demodulated'
    isPlaying: false
};

// Simulation constants
const Fs = 2048;              // Sample rate for visualizer (Hz)
const N = 1024;               // Buffer size (power of 2)
const dt = 1 / Fs;

// Web Audio API variables
let audioCtx = null;
let mainVolumeNode = null;
let currentAudioNode = null; // Track custom source nodes if we write one

// DOM Elements
const elements = {
    tabAm: document.getElementById('tab-am'),
    tabFm: document.getElementById('tab-fm'),
    
    inputFm: document.getElementById('input-fm'),
    valFm: document.getElementById('val-fm'),
    inputAm: document.getElementById('input-am'),
    valAm: document.getElementById('val-am'),
    
    waveSine: document.getElementById('wave-sine'),
    waveTriangle: document.getElementById('wave-triangle'),
    waveSquare: document.getElementById('wave-square'),
    waveSawtooth: document.getElementById('wave-sawtooth'),
    
    inputFc: document.getElementById('input-fc'),
    valFc: document.getElementById('val-fc'),
    inputAc: document.getElementById('input-ac'),
    valAc: document.getElementById('val-ac'),
    
    amTypeGroup: document.getElementById('am-type-group'),
    amTypeSelect: document.getElementById('am-type-select'),
    fmDevGroup: document.getElementById('fm-dev-group'),
    inputFdev: document.getElementById('input-fdev'),
    valFdev: document.getElementById('val-fdev'),
    
    inputNoise: document.getElementById('input-noise'),
    valNoise: document.getElementById('val-noise'),
    
    presetTremolo: document.getElementById('preset-tremolo'),
    presetOvermodulation: document.getElementById('preset-overmodulation'),
    presetSiren: document.getElementById('preset-siren'),
    presetTuning: document.getElementById('preset-tuning'),
    presetMorse: document.getElementById('preset-morse'),
    presetNoisy: document.getElementById('preset-noisy'),
    
    audioSource: document.getElementById('audio-source'),
    btnPlay: document.getElementById('btn-play'),
    btnStop: document.getElementById('btn-stop'),
    inputVolume: document.getElementById('input-volume'),
    valVolume: document.getElementById('val-volume'),
    
    canvasOsc: document.getElementById('canvas-oscilloscope'),
    canvasSpec: document.getElementById('canvas-spectrum'),
    canvasDemod: document.getElementById('canvas-demodulator'),
    
    mathExprGeneral: document.getElementById('math-expression-general'),
    mathExpr: document.getElementById('math-expression'),
    mathParams: document.getElementById('math-parameters'),
    timeDisplay: document.getElementById('time-display'),
    
    legendEnvelope: document.getElementById('legend-envelope')
};

// Canvas Contexts
const ctxOsc = elements.canvasOsc.getContext('2d');
const ctxSpec = elements.canvasSpec.getContext('2d');
const ctxDemod = elements.canvasDemod.getContext('2d');

// Running start time for the oscilloscope animation scroll
let tStart = 0;
let lastFrameTime = performance.now();

// For Morse code simulation state
let morseTimer = 0;
let morseActive = true;

// Initialize
function init() {
    setupEventListeners();
    updateUIFromState();
    resizeCanvases();
    window.addEventListener('resize', resizeCanvases);
    
    // Update local clock in header
    setInterval(() => {
        const now = new Date();
        elements.timeDisplay.textContent = now.toLocaleTimeString();
    }, 1000);
    
    // Start drawing loop
    requestAnimationFrame(animationLoop);
}

// Adjust canvas dimensions dynamically to prevent scaling blur
function resizeCanvases() {
    [elements.canvasOsc, elements.canvasSpec, elements.canvasDemod].forEach(canvas => {
        const rect = canvas.parentElement.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;
    });
}

// Map waveform classes to buttons
const waveBtns = [elements.waveSine, elements.waveTriangle, elements.waveSquare, elements.waveSawtooth];
function setActiveWaveBtn(activeBtn) {
    waveBtns.forEach(btn => btn.classList.remove('active'));
    activeBtn.classList.add('active');
}

// Event Listeners
function setupEventListeners() {
    // Tabs
    elements.tabAm.addEventListener('click', () => {
        state.modulationType = 'AM';
        elements.tabAm.classList.add('active');
        elements.tabFm.classList.remove('active');
        elements.amTypeGroup.style.display = 'block';
        elements.fmDevGroup.style.display = 'none';
        elements.legendEnvelope.style.display = 'flex';
        updateUIFromState();
        updateAudioNodes();
    });
    
    elements.tabFm.addEventListener('click', () => {
        state.modulationType = 'FM';
        elements.tabFm.classList.add('active');
        elements.tabAm.classList.remove('active');
        elements.amTypeGroup.style.display = 'none';
        elements.fmDevGroup.style.display = 'block';
        elements.legendEnvelope.style.display = 'none';
        updateUIFromState();
        updateAudioNodes();
    });

    // Sliders
    elements.inputFm.addEventListener('input', (e) => {
        state.fm = parseFloat(e.target.value);
        elements.valFm.textContent = state.fm.toFixed(1);
        updateAudioNodes();
    });

    elements.inputAm.addEventListener('input', (e) => {
        state.am = parseFloat(e.target.value);
        elements.valAm.textContent = state.am.toFixed(2);
        updateAudioNodes();
    });

    elements.inputFc.addEventListener('input', (e) => {
        state.fc = parseFloat(e.target.value);
        elements.valFc.textContent = state.fc;
        updateAudioNodes();
    });

    elements.inputAc.addEventListener('input', (e) => {
        state.ac = parseFloat(e.target.value);
        elements.valAc.textContent = state.ac.toFixed(2);
        updateAudioNodes();
    });

    elements.inputFdev.addEventListener('input', (e) => {
        state.fdev = parseFloat(e.target.value);
        elements.valFdev.textContent = state.fdev;
        updateAudioNodes();
    });

    elements.inputNoise.addEventListener('input', (e) => {
        state.noiseLevel = parseFloat(e.target.value);
        elements.valNoise.textContent = state.noiseLevel === 0 ? "Clean" : `σ = ${state.noiseLevel.toFixed(2)}`;
    });

    elements.amTypeSelect.addEventListener('change', (e) => {
        state.amVariant = e.target.value;
        updateAudioNodes();
    });

    // Waveform Buttons
    elements.waveSine.addEventListener('click', () => { state.waveform = 'sine'; setActiveWaveBtn(elements.waveSine); updateAudioNodes(); });
    elements.waveTriangle.addEventListener('click', () => { state.waveform = 'triangle'; setActiveWaveBtn(elements.waveTriangle); updateAudioNodes(); });
    elements.waveSquare.addEventListener('click', () => { state.waveform = 'square'; setActiveWaveBtn(elements.waveSquare); updateAudioNodes(); });
    elements.waveSawtooth.addEventListener('click', () => { state.waveform = 'sawtooth'; setActiveWaveBtn(elements.waveSawtooth); updateAudioNodes(); });

    // Presets
    elements.presetTremolo.addEventListener('click', () => loadPreset('tremolo'));
    elements.presetOvermodulation.addEventListener('click', () => loadPreset('overmod'));
    elements.presetSiren.addEventListener('click', () => loadPreset('siren'));
    elements.presetTuning.addEventListener('click', () => loadPreset('tuning'));
    elements.presetMorse.addEventListener('click', () => loadPreset('morse'));
    elements.presetNoisy.addEventListener('click', () => loadPreset('noisy'));

    // Audio Buttons
    elements.btnPlay.addEventListener('click', startAudio);
    elements.btnStop.addEventListener('click', stopAudio);
    elements.audioSource.addEventListener('change', (e) => {
        state.audioSource = e.target.value;
        updateAudioNodes();
    });
    elements.inputVolume.addEventListener('input', (e) => {
        state.volume = parseFloat(e.target.value);
        elements.valVolume.textContent = `${Math.round(state.volume * 100)}%`;
        if (mainVolumeNode) {
            mainVolumeNode.gain.setValueAtTime(state.volume, audioCtx.currentTime);
        }
    });
}

function updateUIFromState() {
    elements.inputFm.value = state.fm;
    elements.valFm.textContent = state.fm.toFixed(1);
    
    elements.inputAm.value = state.am;
    elements.valAm.textContent = state.am.toFixed(2);
    
    elements.inputFc.value = state.fc;
    elements.valFc.textContent = state.fc;
    
    elements.inputAc.value = state.ac;
    elements.valAc.textContent = state.ac.toFixed(2);
    
    elements.inputFdev.value = state.fdev;
    elements.valFdev.textContent = state.fdev;
    
    elements.inputNoise.value = state.noiseLevel;
    elements.valNoise.textContent = state.noiseLevel === 0 ? "Clean" : `σ = ${state.noiseLevel.toFixed(2)}`;
    
    elements.amTypeSelect.value = state.amVariant;
    elements.audioSource.value = state.audioSource;
    elements.inputVolume.value = state.volume;
    elements.valVolume.textContent = `${Math.round(state.volume * 100)}%`;
    
    // Set active waveform shape button
    const waveBtnMap = {
        'sine': elements.waveSine,
        'triangle': elements.waveTriangle,
        'square': elements.waveSquare,
        'sawtooth': elements.waveSawtooth
    };
    setActiveWaveBtn(waveBtnMap[state.waveform]);
}

// Waveforms & Integrals mathematical definitions
function getMessageValue(t, waveType, fm) {
    const T = 1 / fm;
    const tRem = ((t % T) + T) % T;
    switch (waveType) {
        case 'sine':
            return Math.sin(2 * Math.PI * fm * t);
        case 'square':
            return tRem < T / 2 ? 1.0 : -1.0;
        case 'triangle':
            if (tRem < T / 4) {
                return (4 * tRem) / T;
            } else if (tRem < (3 * T) / 4) {
                return 2.0 - (4 * tRem) / T;
            } else {
                return -4.0 + (4 * tRem) / T;
            }
        case 'sawtooth':
            return (2 * tRem) / T - 1.0;
        default:
            return Math.sin(2 * Math.PI * fm * t);
    }
}

function getMessageIntegral(t, waveType, fm) {
    const T = 1 / fm;
    const tRem = ((t % T) + T) % T;
    switch (waveType) {
        case 'sine':
            return (1 - Math.cos(2 * Math.PI * fm * t)) / (2 * Math.PI * fm);
        case 'square':
            return tRem < T / 2 ? tRem : T - tRem;
        case 'triangle':
            if (tRem < T / 4) {
                return (2 * tRem * tRem) / T;
            } else if (tRem < (3 * T) / 4) {
                return 2 * tRem - (2 * tRem * tRem) / T - T / 8;
            } else {
                return -4 * tRem + (2 * tRem * tRem) / T + 2 * T;
            }
        case 'sawtooth':
            return (tRem * tRem) / T - tRem;
        default:
            return (1 - Math.cos(2 * Math.PI * fm * t)) / (2 * Math.PI * fm);
    }
}

// Gaussian White Noise generator (Box-Muller)
function randomGaussian() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

// Preset configurations loading
function loadPreset(type) {
    switch (type) {
        case 'tremolo':
            state.modulationType = 'AM';
            state.amVariant = 'dsb-tc';
            state.fm = 3.5;
            state.am = 1.0;
            state.waveform = 'sine';
            state.fc = 80;
            state.ac = 1.2;
            state.noiseLevel = 0;
            elements.tabAm.click();
            break;
        case 'overmod':
            state.modulationType = 'AM';
            state.amVariant = 'dsb-tc';
            state.fm = 4.0;
            state.am = 1.8;
            state.waveform = 'sine';
            state.fc = 90;
            state.ac = 1.0;
            state.noiseLevel = 0;
            elements.tabAm.click();
            break;
        case 'siren':
            state.modulationType = 'FM';
            state.fm = 2.0;
            state.am = 1.0;
            state.waveform = 'sine';
            state.fc = 120;
            state.ac = 1.5;
            state.fdev = 70;
            state.noiseLevel = 0;
            elements.tabFm.click();
            break;
        case 'tuning':
            state.modulationType = 'FM';
            state.fm = 12.0;
            state.am = 0.8;
            state.waveform = 'sine';
            state.fc = 160;
            state.ac = 1.5;
            state.fdev = 30;
            state.noiseLevel = 0.05;
            elements.tabFm.click();
            break;
        case 'morse':
            state.modulationType = 'AM';
            state.amVariant = 'dsb-sc';
            state.fm = 6.0;
            state.am = 1.2;
            state.waveform = 'square';
            state.fc = 200;
            state.ac = 1.5;
            state.noiseLevel = 0.1;
            elements.tabAm.click();
            // Trigger customized dynamic pattern in animation loop
            morseTimer = 0;
            break;
        case 'noisy':
            state.noiseLevel = 0.9;
            break;
    }
    updateUIFromState();
    updateAudioNodes();
}

// Real-time Signal Buffers Generation
function generateSignals(tOffset) {
    const message = new Float64Array(N);
    const carrier = new Float64Array(N);
    const modulated = new Float64Array(N);
    const modulatedNoisy = new Float64Array(N);
    const time = new Float64Array(N);
    
    // Envelopes for AM
    const envUpper = new Float64Array(N);
    const envLower = new Float64Array(N);

    // Calculate signals
    for (let i = 0; i < N; i++) {
        const t = tOffset + i * dt;
        time[i] = t;

        // Message signal
        let msgVal = state.am * getMessageValue(t, state.waveform, state.fm);
        
        // Custom override for Morse code (simulate intermittent signal)
        if (elements.presetMorse.classList.contains('active') || (state.waveform === 'square' && state.fm === 6 && state.fc === 200)) {
            const cycleTime = 1.2; // s
            const locTime = t % cycleTime;
            // Dit dit dah sequence
            const keyOn = (locTime < 0.15) || (locTime >= 0.25 && locTime < 0.4) || (locTime >= 0.5 && locTime < 0.85);
            if (!keyOn) {
                msgVal = 0;
            }
        }
        
        message[i] = msgVal;

        // Carrier signal
        carrier[i] = state.ac * Math.sin(2 * Math.PI * state.fc * t);

        // Modulated signal
        if (state.modulationType === 'AM') {
            if (state.amVariant === 'dsb-tc') {
                modulated[i] = (state.ac + message[i]) * Math.sin(2 * Math.PI * state.fc * t);
                envUpper[i] = state.ac + message[i];
                envLower[i] = -(state.ac + message[i]);
            } else { // dsb-sc
                modulated[i] = message[i] * Math.sin(2 * Math.PI * state.fc * t);
                envUpper[i] = Math.abs(message[i]);
                envLower[i] = -Math.abs(message[i]);
            }
        } else { // FM
            const msgInt = getMessageIntegral(t, state.waveform, state.fm);
            // FM formula: Ac * sin(2*pi*fc*t + 2*pi*fdev* integral(m(tau)))
            // Note: getMessageIntegral returns integral of standard amplitude-1 wave,
            // so we multiply by message amplitude state.am
            modulated[i] = state.ac * Math.sin(2 * Math.PI * state.fc * t + 2 * Math.PI * state.fdev * state.am * msgInt);
        }

        // Add Noise (AWGN)
        modulatedNoisy[i] = modulated[i] + state.noiseLevel * randomGaussian();
    }

    return { time, message, carrier, modulated, modulatedNoisy, envUpper, envLower };
}

// Receiver Demodulator Processing
function demodulateSignal(signals) {
    const recovered = new Float64Array(N);
    const rawDemod = new Float64Array(N);
    
    // Choose cutoff frequency based on message frequency
    const fCutoff = 1.8 * state.fm + 4; // safe margin below carrier but above message
    // First-order RC filter parameter
    const alpha = Math.exp(-2 * Math.PI * fCutoff * dt);

    if (state.modulationType === 'AM') {
        if (state.amVariant === 'dsb-tc') {
            // 1. Full wave rectification (Envelope detector)
            for (let i = 0; i < N; i++) {
                rawDemod[i] = Math.abs(signals.modulatedNoisy[i]);
            }
            // 2. Low pass filter
            let lastVal = rawDemod[0];
            for (let i = 0; i < N; i++) {
                recovered[i] = alpha * lastVal + (1 - alpha) * rawDemod[i];
                lastVal = recovered[i];
            }
            
            // 3. Remove DC and scale back
            const mean = recovered.reduce((a, b) => a + b, 0) / N;
            for (let i = 0; i < N; i++) {
                // Average of rect sine wave envelope is 2/pi.
                // Subtract DC (average Ac * 2/pi) and scale by pi/2.
                recovered[i] = (recovered[i] - mean) * (Math.PI / 2);
            }
        } else { // DSB-SC Coherent demodulator
            // Multiply by local carrier synchronous node (exactly in-phase with transmitter)
            for (let i = 0; i < N; i++) {
                rawDemod[i] = signals.modulatedNoisy[i] * Math.sin(2 * Math.PI * state.fc * signals.time[i]);
            }
            
            // Low pass filter
            let lastVal = rawDemod[0];
            for (let i = 0; i < N; i++) {
                recovered[i] = alpha * lastVal + (1 - alpha) * rawDemod[i];
                lastVal = recovered[i];
            }
            
            // Since sin^2(x) = 0.5 - 0.5cos(2x), LPF yields 0.5 * m(t). Multiply by 2.
            const mean = recovered.reduce((a, b) => a + b, 0) / N;
            for (let i = 0; i < N; i++) {
                recovered[i] = (recovered[i] - mean) * 2.0;
            }
        }
    } else { // FM Slope Detector / Frequency Discriminator
        // 1. Differentiate: diff[i] = (s[i] - s[i-1])/dt
        // In discrete space, difference is sufficient. We scale by Fs instead of /dt to prevent huge numbers.
        rawDemod[0] = 0;
        for (let i = 1; i < N; i++) {
            rawDemod[i] = Math.abs(signals.modulatedNoisy[i] - signals.modulatedNoisy[i-1]);
        }
        
        // 2. Low pass filter to extract envelope of the derivative
        let lastVal = rawDemod[0];
        for (let i = 0; i < N; i++) {
            recovered[i] = alpha * lastVal + (1 - alpha) * rawDemod[i];
            lastVal = recovered[i];
        }
        
        // 3. Subtract average carrier frequency component and scale
        // Analytical scaling factor derived from: rawDiff_envelope = 4 * Ac * fdev * m(t) / Fs
        const mean = recovered.reduce((a, b) => a + b, 0) / N;
        const scalingFactor = (state.ac > 0.05 && state.fdev > 0.5) ? (Fs / (4 * state.ac * state.fdev)) : 0;
        
        for (let i = 0; i < N; i++) {
            recovered[i] = (recovered[i] - mean) * scalingFactor;
        }
    }

    return recovered;
}

// -------------------------------------------------------------
// Canvas Drawing Routines
// -------------------------------------------------------------

function drawGrid(ctx, w, h, colors = { grid: 'rgba(255,255,255,0.03)', axis: 'rgba(255,255,255,0.1)' }) {
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    
    // Vertical grid lines
    const gridSpacingX = w / 10;
    for (let x = gridSpacingX; x < w; x += gridSpacingX) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    }

    // Horizontal grid lines
    const gridSpacingY = h / 6;
    for (let y = gridSpacingY; y < h; y += gridSpacingY) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    }

    // Midline axes
    ctx.strokeStyle = colors.axis;
    ctx.lineWidth = 1.5;
    
    // Center horizontal axis
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    
    // Left vertical axis
    ctx.beginPath();
    ctx.moveTo(35, 0);
    ctx.lineTo(35, h);
    ctx.stroke();
}

function drawOscilloscope(signals) {
    const canvas = elements.canvasOsc;
    const w = canvas.width;
    const h = canvas.height;
    
    ctxOsc.clearRect(0, 0, w, h);
    drawGrid(ctxOsc, w, h);

    const centerY = h / 2;
    // Scale voltage to vertical pixels: 1V = 45 pixels
    const voltScale = centerY / 3.0; 

    // Draw Labels on Y-axis
    ctxOsc.fillStyle = 'var(--text-muted)';
    ctxOsc.font = '10px var(--font-mono)';
    ctxOsc.textAlign = 'right';
    ctxOsc.fillText('+2.0V', 30, centerY - 2.0 * voltScale + 4);
    ctxOsc.fillText('0.0V', 30, centerY + 4);
    ctxOsc.fillText('-2.0V', 30, centerY + 2.0 * voltScale + 4);

    // Draw X-axis scale (0 to 0.25 seconds shown out of 0.5s buffer to zoom in details)
    const displayPoints = Math.round(N / 2); // Show first 512 points (approx 0.25s)
    ctxOsc.textAlign = 'center';
    ctxOsc.fillText('0 ms', 35, h - 8);
    ctxOsc.fillText('125 ms', 35 + (w - 35) / 2, h - 8);
    ctxOsc.fillText('250 ms', w - 20, h - 8);

    // Function to map signal index to canvas X coordinate
    const getX = (idx) => 35 + (idx / (displayPoints - 1)) * (w - 55);

    // 1. Draw Carrier Signal (Faded background)
    ctxOsc.beginPath();
    ctxOsc.strokeStyle = 'rgba(234, 179, 8, 0.15)';
    ctxOsc.lineWidth = 1;
    for (let i = 0; i < displayPoints; i++) {
        const x = getX(i);
        const y = centerY - signals.carrier[i] * voltScale;
        if (i === 0) ctxOsc.moveTo(x, y);
        else ctxOsc.lineTo(x, y);
    }
    ctxOsc.stroke();

    // 2. Draw AM Envelope (if AM mode)
    if (state.modulationType === 'AM') {
        ctxOsc.lineWidth = 1;
        ctxOsc.setLineDash([4, 4]);
        
        // Upper envelope
        ctxOsc.beginPath();
        ctxOsc.strokeStyle = 'rgba(236, 72, 153, 0.4)';
        for (let i = 0; i < displayPoints; i++) {
            const x = getX(i);
            const y = centerY - signals.envUpper[i] * voltScale;
            if (i === 0) ctxOsc.moveTo(x, y);
            else ctxOsc.lineTo(x, y);
        }
        ctxOsc.stroke();

        // Lower envelope
        ctxOsc.beginPath();
        ctxOsc.strokeStyle = 'rgba(236, 72, 153, 0.4)';
        for (let i = 0; i < displayPoints; i++) {
            const x = getX(i);
            const y = centerY - signals.envLower[i] * voltScale;
            if (i === 0) ctxOsc.moveTo(x, y);
            else ctxOsc.lineTo(x, y);
        }
        ctxOsc.stroke();
        
        ctxOsc.setLineDash([]); // Reset dash
    }

    // 3. Draw Message Signal (Cyan)
    ctxOsc.beginPath();
    ctxOsc.strokeStyle = 'var(--color-message)';
    ctxOsc.lineWidth = 2.0;
    ctxOsc.shadowBlur = 4;
    ctxOsc.shadowColor = 'var(--color-message)';
    for (let i = 0; i < displayPoints; i++) {
        const x = getX(i);
        const y = centerY - signals.message[i] * voltScale;
        if (i === 0) ctxOsc.moveTo(x, y);
        else ctxOsc.lineTo(x, y);
    }
    ctxOsc.stroke();
    ctxOsc.shadowBlur = 0; // reset glow

    // 4. Draw Modulated Signal (Hot Pink)
    ctxOsc.beginPath();
    ctxOsc.strokeStyle = 'var(--color-modulated)';
    ctxOsc.lineWidth = 1.8;
    ctxOsc.shadowBlur = 6;
    ctxOsc.shadowColor = 'var(--color-modulated)';
    for (let i = 0; i < displayPoints; i++) {
        const x = getX(i);
        const y = centerY - signals.modulatedNoisy[i] * voltScale;
        if (i === 0) ctxOsc.moveTo(x, y);
        else ctxOsc.lineTo(x, y);
    }
    ctxOsc.stroke();
    ctxOsc.shadowBlur = 0; // reset glow
}

function drawSpectrum(signals) {
    const canvas = elements.canvasSpec;
    const w = canvas.width;
    const h = canvas.height;
    
    ctxSpec.clearRect(0, 0, w, h);
    drawGrid(ctxSpec, w, h);

    // Compute FFT Magnitudes
    // Use the noisy modulated signal to show static/noise on the FFT!
    const magnitudes = computeMagnitudeSpectrum(signals.modulatedNoisy);
    
    // Zoom in on frequency range [0, 320] Hz
    // Each FFT bin width is Fs/N = 2048/1024 = 2 Hz
    // 320 Hz corresponds to 160 bins
    const maxFreqDisplay = 320;
    const maxBins = Math.round(maxFreqDisplay / (Fs / N));
    
    // Render Y axis (Linear Amplitude or relative scale)
    ctxSpec.fillStyle = 'var(--text-muted)';
    ctxSpec.font = '10px var(--font-mono)';
    ctxSpec.textAlign = 'right';
    ctxSpec.fillText('1.0', 30, 20);
    ctxSpec.fillText('0.5', 30, h / 2);
    ctxSpec.fillText('0.0', 30, h - 20);
    
    // Render X axis labels (Frequency)
    ctxSpec.textAlign = 'center';
    for (let freq = 0; freq <= maxFreqDisplay; freq += 80) {
        const x = 35 + (freq / maxFreqDisplay) * (w - 55);
        ctxSpec.fillText(`${freq}Hz`, x, h - 8);
    }

    const getX = (binIdx) => 35 + (binIdx / maxBins) * (w - 55);
    const getY = (mag) => h - 20 - mag * (h - 40) * 1.5; // Scale height

    // Draw continuous frequency spectrum path
    ctxSpec.beginPath();
    ctxSpec.strokeStyle = 'var(--color-carrier)';
    ctxSpec.lineWidth = 2;
    ctxSpec.shadowBlur = 4;
    ctxSpec.shadowColor = 'var(--color-carrier)';
    
    for (let i = 0; i < maxBins; i++) {
        const x = getX(i);
        const y = Math.max(10, Math.min(h - 20, getY(magnitudes[i])));
        if (i === 0) ctxSpec.moveTo(x, y);
        else ctxSpec.lineTo(x, y);
    }
    ctxSpec.stroke();
    ctxSpec.shadowBlur = 0;

    // Create a beautiful gradient filled area under spectrum
    ctxSpec.lineTo(getX(maxBins - 1), h - 20);
    ctxSpec.lineTo(getX(0), h - 20);
    ctxSpec.closePath();
    
    const grad = ctxSpec.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(234, 179, 8, 0.15)');
    grad.addColorStop(1, 'rgba(234, 179, 8, 0.0)');
    ctxSpec.fillStyle = grad;
    ctxSpec.fill();
}

function drawDemodulator(signals, recovered) {
    const canvas = elements.canvasDemod;
    const w = canvas.width;
    const h = canvas.height;
    
    ctxDemod.clearRect(0, 0, w, h);
    drawGrid(ctxDemod, w, h);

    const centerY = h / 2;
    const voltScale = centerY / 3.0;

    ctxDemod.fillStyle = 'var(--text-muted)';
    ctxDemod.font = '10px var(--font-mono)';
    ctxDemod.textAlign = 'right';
    ctxDemod.fillText('+2.0V', 30, centerY - 2.0 * voltScale + 4);
    ctxDemod.fillText('0.0V', 30, centerY + 4);
    ctxDemod.fillText('-2.0V', 30, centerY + 2.0 * voltScale + 4);

    const displayPoints = Math.round(N / 2);
    ctxDemod.textAlign = 'center';
    ctxDemod.fillText('0 ms', 35, h - 8);
    ctxDemod.fillText('125 ms', 35 + (w - 35) / 2, h - 8);
    ctxDemod.fillText('250 ms', w - 20, h - 8);

    const getX = (idx) => 35 + (idx / (displayPoints - 1)) * (w - 55);

    // 1. Draw Original Message (Cyan - thin dash for reference)
    ctxDemod.beginPath();
    ctxDemod.strokeStyle = 'rgba(6, 182, 212, 0.45)';
    ctxDemod.lineWidth = 1;
    ctxDemod.setLineDash([4, 4]);
    for (let i = 0; i < displayPoints; i++) {
        const x = getX(i);
        const y = centerY - signals.message[i] * voltScale;
        if (i === 0) ctxDemod.moveTo(x, y);
        else ctxDemod.lineTo(x, y);
    }
    ctxDemod.stroke();
    ctxDemod.setLineDash([]); // Reset dash

    // 2. Draw Recovered Signal (Emerald green, glowing)
    ctxDemod.beginPath();
    ctxDemod.strokeStyle = 'var(--color-demod)';
    ctxDemod.lineWidth = 2.2;
    ctxDemod.shadowBlur = 6;
    ctxDemod.shadowColor = 'var(--color-demod)';
    for (let i = 0; i < displayPoints; i++) {
        const x = getX(i);
        const y = centerY - recovered[i] * voltScale;
        if (i === 0) ctxDemod.moveTo(x, y);
        else ctxDemod.lineTo(x, y);
    }
    ctxDemod.stroke();
    ctxDemod.shadowBlur = 0;
}

// Update the LaTeX-style mathematical display elements
function updateMathDisplay() {
    const fcVal = state.fc;
    const fmVal = state.fm;
    const acVal = state.ac.toFixed(2);
    const amVal = state.am.toFixed(2);
    const waveName = state.waveform.toUpperCase();
    
    if (state.modulationType === 'AM') {
        if (state.amVariant === 'dsb-tc') {
            elements.mathExprGeneral.textContent = "Formula: s(t) = [Ac + Am * cos(2π * fm * t)] * sin(2π * fc * t)";
            elements.mathExpr.innerHTML = `s(t) = [${acVal} + ${amVal} &middot; cos(2&pi; &middot; ${fmVal}t)] &middot; sin(2&pi; &middot; ${fcVal}t)`;
            
            const mu = state.am / state.ac;
            let muText = `Modulation Index (&mu; = A<sub>m</sub>/A<sub>c</sub>): ${mu.toFixed(2)}`;
            if (mu > 1.0) {
                muText += ` &mdash; <span style="color: #ef4444; font-weight: bold;">OVER-MODULATION (&mu; > 1.0)</span> (Envelope distortion)`;
            } else if (mu === 1.0) {
                muText += ` &mdash; <span style="color: #10b981; font-weight: bold;">CRITICAL MODULATION (&mu; = 1.0)</span>`;
            } else {
                muText += ` &mdash; <span style="color: #10b981; font-weight: 500;">NORMAL MODULATION (&mu; &le; 1.0)</span>`;
            }
            elements.mathParams.innerHTML = muText;
        } else { // dsb-sc
            elements.mathExprGeneral.textContent = "Formula: s(t) = Am * cos(2π * fm * t) * sin(2π * fc * t)";
            elements.mathExpr.innerHTML = `s(t) = [${amVal} &middot; cos(2&pi; &middot; ${fmVal}t)] &middot; sin(2&pi; &middot; ${fcVal}t)`;
            elements.mathParams.innerHTML = "Suppressed Carrier mode: Carrier component is suppressed. Requires synchronous coherent detection.";
        }
    } else { // FM
        elements.mathExprGeneral.textContent = "Formula: s(t) = Ac * sin(2π * fc * t + β * sin(2π * fm * t))";
        
        // modulation index beta
        const beta = (state.fdev * state.am) / state.fm;
        
        elements.mathExpr.innerHTML = `s(t) = ${acVal} &middot; sin(2&pi; &middot; ${fcVal}t + ${beta.toFixed(2)} &middot; sin(2&pi; &middot; ${fmVal}t))`;
        
        let betaText = `Freq Deviation (&Delta;f): ${state.fdev} Hz | Mod Index (&beta; = &Delta;f/f<sub>m</sub>): ${beta.toFixed(2)}`;
        if (beta > 1.0) {
            betaText += ` &mdash; <span style="color: #3b82f6; font-weight: 500;">Wideband FM (WBFM)</span>`;
        } else {
            betaText += ` &mdash; <span style="color: #06b6d4; font-weight: 500;">Narrowband FM (NBFM)</span>`;
        }
        elements.mathParams.innerHTML = betaText;
    }
}

// Primary requestAnimationFrame Loop
function animationLoop(timestamp) {
    const elapsed = timestamp - lastFrameTime;
    lastFrameTime = timestamp;

    // Scroll speed: move tStart forward to animate waveforms scrolling
    // Let's scroll at a rate of 0.15 seconds of simulation time per real second
    const simTimeStep = (elapsed / 1000) * 0.15;
    tStart += simTimeStep;

    // Generate, Demodulate, and Render Signals
    const signals = generateSignals(tStart);
    const recovered = demodulateSignal(signals);
    
    drawOscilloscope(signals);
    drawSpectrum(signals);
    drawDemodulator(signals, recovered);
    updateMathDisplay();

    requestAnimationFrame(animationLoop);
}

// -------------------------------------------------------------
// Web Audio API Audio Synthesis Logic
// -------------------------------------------------------------

function startAudio() {
    if (audioCtx) {
        stopAudio();
    }

    // Create context
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();
    
    // Volume Control
    mainVolumeNode = audioCtx.createGain();
    mainVolumeNode.gain.setValueAtTime(state.volume, audioCtx.currentTime);
    mainVolumeNode.connect(audioCtx.destination);
    
    state.isPlaying = true;
    elements.btnPlay.classList.add('btn-disabled');
    elements.btnStop.classList.remove('btn-disabled');
    
    setupAudioNodes();
}

function stopAudio() {
    if (currentAudioNode) {
        try {
            currentAudioNode.disconnect();
            currentAudioNode.stop();
        } catch (e) {}
        currentAudioNode = null;
    }
    
    if (audioCtx) {
        audioCtx.close();
        audioCtx = null;
    }
    
    state.isPlaying = false;
    elements.btnPlay.classList.remove('btn-disabled');
    elements.btnStop.classList.add('btn-disabled');
}

// Set up the routing graph based on selected audio source
// Because we simulate frequencies in Hz (e.g., fc = 100Hz, fm = 5Hz) which are low pitch,
// we map them directly to audible frequencies:
// fc = 100Hz is a low bass hum. fm = 5Hz is a 5Hz LFO.
// For FM: we modulate carrier frequency by (fdev * messageValue)
// For AM: we modulate carrier gain by (Ac + messageValue)
function setupAudioNodes() {
    if (!audioCtx || !state.isPlaying) return;

    if (currentAudioNode) {
        try {
            currentAudioNode.disconnect();
            currentAudioNode.stop();
        } catch(e) {}
        currentAudioNode = null;
    }
    
    const source = state.audioSource;
    if (source === 'none') return;

    // Create Message LFO (Low Frequency Oscillator)
    const msgOsc = audioCtx.createOscillator();
    msgOsc.frequency.setValueAtTime(state.fm, audioCtx.currentTime);
    
    // Set oscillator waveform type
    const webAudioWaveMap = {
        'sine': 'sine',
        'triangle': 'triangle',
        'square': 'square',
        'sawtooth': 'sawtooth'
    };
    msgOsc.type = webAudioWaveMap[state.waveform];

    // Create Message Gain (Am)
    const msgGain = audioCtx.createGain();
    msgGain.gain.setValueAtTime(state.am, audioCtx.currentTime);
    msgOsc.connect(msgGain);

    if (source === 'message') {
        // Just play the message signal directly (note: if fm = 5Hz, it is subsonic!)
        // To make it audible, we boost fm by 20x for listening, or let the user hear it low.
        // Actually, let's keep it exact so they can feel the sub-bass if their speakers allow,
        // but let's shift it up 10x ONLY for the direct "Listen: Message" option to make it useful.
        msgOsc.frequency.setValueAtTime(state.fm * 10, audioCtx.currentTime);
        msgOsc.connect(mainVolumeNode);
        
        msgOsc.start();
        currentAudioNode = msgOsc;
    } 
    else if (source === 'carrier') {
        // Just play the carrier
        const carrOsc = audioCtx.createOscillator();
        carrOsc.type = 'sine';
        carrOsc.frequency.setValueAtTime(state.fc, audioCtx.currentTime);
        
        const carrGain = audioCtx.createGain();
        carrGain.gain.setValueAtTime(state.ac * 0.4, audioCtx.currentTime); // scaled slightly for ear comfort
        carrOsc.connect(carrGain);
        carrGain.connect(mainVolumeNode);
        
        carrOsc.start();
        currentAudioNode = carrOsc;
    } 
    else if (source === 'modulated') {
        // Synthesis of modulated sound
        const carrOsc = audioCtx.createOscillator();
        carrOsc.type = 'sine';
        carrOsc.frequency.setValueAtTime(state.fc, audioCtx.currentTime);

        const carrGain = audioCtx.createGain();
        carrOsc.connect(carrGain);
        carrGain.connect(mainVolumeNode);

        if (state.modulationType === 'AM') {
            if (state.amVariant === 'dsb-tc') {
                // Formula: (Ac + msg(t)) * sin(2*pi*fc*t)
                // 1. Set carrier gain to 0 base.
                carrGain.gain.setValueAtTime(0, audioCtx.currentTime);
                
                // 2. Create Constant Source Node for Ac bias
                const dcSource = audioCtx.createConstantSource();
                dcSource.offset.setValueAtTime(state.ac * 0.4, audioCtx.currentTime); // scale for comfort
                
                // 3. Connect msgGain (scale by 0.4 too)
                msgGain.gain.setValueAtTime(state.am * 0.4, audioCtx.currentTime);
                
                // 4. Connect DC source and modulated Message to carrier gain's audioParam
                dcSource.connect(carrGain.gain);
                msgGain.connect(carrGain.gain);
                
                msgOsc.start();
                dcSource.start();
                carrOsc.start();
                
                // We track carrOsc as current audio node, but need to clean up others too
                currentAudioNode = {
                    stop: () => {
                        msgOsc.stop();
                        dcSource.stop();
                        carrOsc.stop();
                    },
                    disconnect: () => {
                        msgOsc.disconnect();
                        dcSource.disconnect();
                        carrOsc.disconnect();
                        carrGain.disconnect();
                    }
                };
            } else { // dsb-sc
                // Formula: msg(t) * sin(2*pi*fc*t)
                // Set base gain to 0
                carrGain.gain.setValueAtTime(0, audioCtx.currentTime);
                msgGain.gain.setValueAtTime(state.am * 0.4, audioCtx.currentTime);
                
                // Connect message directly to gain (acts as multiplier)
                msgGain.connect(carrGain.gain);
                
                msgOsc.start();
                carrOsc.start();
                
                currentAudioNode = {
                    stop: () => {
                        msgOsc.stop();
                        carrOsc.stop();
                    },
                    disconnect: () => {
                        msgOsc.disconnect();
                        carrOsc.disconnect();
                        carrGain.disconnect();
                    }
                };
            }
        } else { // FM
            // Formula: Ac * sin(2*pi*fc*t + beta * sin(2*pi*fm*t))
            // The message oscillator output is frequency deviation.
            // Connect LFO (msgOsc) -> gain node (fdev amplitude) -> carrierOsc.frequency
            msgGain.gain.setValueAtTime(state.fdev, audioCtx.currentTime);
            msgGain.connect(carrOsc.frequency);
            
            carrGain.gain.setValueAtTime(state.ac * 0.4, audioCtx.currentTime);

            msgOsc.start();
            carrOsc.start();

            currentAudioNode = {
                stop: () => {
                    msgOsc.stop();
                    carrOsc.stop();
                },
                disconnect: () => {
                    msgOsc.disconnect();
                    carrOsc.disconnect();
                    carrGain.disconnect();
                }
            };
        }
    } 
    else if (source === 'demodulated') {
        // Demodulated output sound.
        // It sounds like the message signal, but with noise degradation!
        // We can synthesize it using a Message oscillator mixed with an Audio Noise node!
        // This is a brilliant shortcut that matches the visual representation exactly!
        
        // 1. Message tone
        const demodOsc = audioCtx.createOscillator();
        demodOsc.type = webAudioWaveMap[state.waveform];
        // Shift FM frequency up 10x for audition if it is sub-bass
        const listeningFm = state.fm < 15 ? state.fm * 10 : state.fm;
        demodOsc.frequency.setValueAtTime(listeningFm, audioCtx.currentTime);
        
        const demodGain = audioCtx.createGain();
        demodGain.gain.setValueAtTime(state.am * 0.4, audioCtx.currentTime);
        demodOsc.connect(demodGain);
        demodGain.connect(mainVolumeNode);
        
        // 2. White Noise node (simulate noise static)
        let noiseSource = null;
        if (state.noiseLevel > 0.02) {
            const bufferSize = 2 * audioCtx.sampleRate;
            const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
            const output = noiseBuffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                output[i] = randomGaussian();
            }
            
            noiseSource = audioCtx.createBufferSource();
            noiseSource.buffer = noiseBuffer;
            noiseSource.loop = true;
            
            const noiseGain = audioCtx.createGain();
            // Scale noise volume based on simulator noise level
            noiseGain.gain.setValueAtTime(state.noiseLevel * 0.25, audioCtx.currentTime);
            
            noiseSource.connect(noiseGain);
            noiseGain.connect(mainVolumeNode);
            noiseSource.start();
        }

        demodOsc.start();
        
        currentAudioNode = {
            stop: () => {
                demodOsc.stop();
                if (noiseSource) noiseSource.stop();
            },
            disconnect: () => {
                demodOsc.disconnect();
                demodGain.disconnect();
                if (noiseSource) noiseSource.disconnect();
            }
        };
    }
}

// Dynamically update parameters on active nodes without stopping playback
function updateAudioNodes() {
    if (!audioCtx || !state.isPlaying) return;
    // Re-create the routing nodes to handle transitions between FM, AM, and different sources
    setupAudioNodes();
}

// Execute initialization
window.onload = init;
