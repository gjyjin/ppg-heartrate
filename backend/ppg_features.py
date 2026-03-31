import numpy as np


def extract_ppg_features(signal):
    """Extract 8 features from a PPG segment (list or array). Same as notebook."""
    arr = np.asarray(signal, dtype=float)
    if len(arr) < 2:
        return np.zeros(8)  # fallback if segment too short
    mean = np.mean(arr)
    std = np.std(arr)
    if std < 1e-7:
        std = 1e-7
    diff = arr - mean
    skewness = np.mean(np.power(diff, 3)) / (np.power(std, 3) + 1e-7)
    kurtosis = np.mean(np.power(diff, 4)) / (np.power(std, 4) + 1e-7)
    signal_range = np.max(arr) - np.min(arr)
    zero_crossings = np.sum(np.abs(np.diff(np.sign(diff)))) // 2
    rms = np.sqrt(np.mean(np.square(arr)))
    peak_to_peak = signal_range

    # Additional work: modified feature extraction and ML method
    fft_vals = np.fft.rfft(arr)
    fft_power = np.abs(fft_vals)**2
    spectral_mean = np.mean(fft_power)
    dominant_freq_bin = np.argmax(fft_power)

    autocorr = np.correlate(arr - mean, arr - mean, mode='full')
    autocorr = autocorr[autocorr.size // 2:]
    autocorr_lag1 = autocorr[1] if len(autocorr) > 1 else 0

    return np.array([
        mean, std, skewness, kurtosis,
        signal_range, zero_crossings,
        rms, peak_to_peak,
        spectral_mean, dominant_freq_bin,
        autocorr_lag1, np.max(autocorr)
    ], dtype=float)
