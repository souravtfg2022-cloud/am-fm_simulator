/**
 * Cooley-Tukey Radix-2 FFT (Fast Fourier Transform) Implementation
 * In-place computation for arrays of size 2^k.
 */

function bitReverse(re, im) {
    const n = re.length;
    let j = 0;
    for (let i = 0; i < n; i++) {
        if (i < j) {
            // Swap real parts
            let temp = re[i];
            re[i] = re[j];
            re[j] = temp;
            
            // Swap imaginary parts
            temp = im[i];
            im[i] = im[j];
            im[j] = temp;
        }
        let m = n >> 1;
        while (m >= 1 && j >= m) {
            j -= m;
            m >>= 1;
        }
        j += m;
    }
}

/**
 * Computes the 1D Discrete Fourier Transform (DFT) in O(N log N)
 * @param {Float64Array} re Real part of input/output signal (in-place)
 * @param {Float64Array} im Imaginary part of input/output signal (in-place)
 */
function fft(re, im) {
    const n = re.length;
    if ((n & (n - 1)) !== 0) {
        throw new Error("FFT size must be a power of 2");
    }
    
    // Perform bit reversal permutation
    bitReverse(re, im);
    
    // Cooley-Tukey Decimation-in-Time Radix-2 FFT
    for (let len = 2; len <= n; len <<= 1) {
        let angle = -2 * Math.PI / len;
        let wlenRe = Math.cos(angle);
        let wlenIm = Math.sin(angle);
        
        let halfLen = len >> 1;
        
        for (let i = 0; i < n; i += len) {
            let wRe = 1.0;
            let wIm = 0.0;
            
            for (let j = 0; j < halfLen; j++) {
                let targetIdx = i + j + halfLen;
                
                // Complex multiplication: t = w * A[targetIdx]
                let vRe = re[targetIdx] * wRe - im[targetIdx] * wIm;
                let vIm = re[targetIdx] * wIm + im[targetIdx] * wRe;
                
                let uRe = re[i + j];
                let uIm = im[i + j];
                
                // Butterfly update
                re[i + j] = uRe + vRe;
                im[i + j] = uIm + vIm;
                re[targetIdx] = uRe - vRe;
                im[targetIdx] = uIm - vIm;
                
                // Update twiddle factor w = w * wlen
                let nextWRe = wRe * wlenRe - wIm * wlenIm;
                let nextWIm = wRe * wlenIm + wIm * wlenRe;
                wRe = nextWRe;
                wIm = nextWIm;
            }
        }
    }
}

/**
 * Computes the magnitude spectrum of a real-valued signal
 * @param {Float64Array|Array} signal Input signal values
 * @returns {Float64Array} Magnitudes of first N/2 bins
 */
function computeMagnitudeSpectrum(signal) {
    const N = signal.length;
    const re = new Float64Array(signal);
    const im = new Float64Array(N);
    
    fft(re, im);
    
    // Since input is real, the spectrum is symmetric. We only return first N/2 bins.
    const halfSize = N / 2;
    const magnitudes = new Float64Array(halfSize);
    
    // Scale by N to normalize magnitude
    for (let i = 0; i < halfSize; i++) {
        const mag = Math.sqrt(re[i] * re[i] + im[i] * im[i]) / N;
        // Double the magnitude for non-DC bins because we are discarding negative frequencies
        magnitudes[i] = (i === 0) ? mag : mag * 2;
    }
    
    return magnitudes;
}

// Make functions available globally
window.fft = fft;
window.computeMagnitudeSpectrum = computeMagnitudeSpectrum;
