'use client';
import useCamera from './hooks/useCamera';
import SimpleCard from './components/SimpleCard';
import ChartComponent from './components/ChartComponent';
import { useState, useEffect, useRef } from 'react';
import usePPGFromSamples from './hooks/usePPGFromSamples';
import React from 'react';
import { FaHeart, FaCamera, FaHeartbeat, FaFileUpload, FaSave, FaDownload, FaDesktop, FaDatabase, FaSignal } from 'react-icons/fa';
import {
  computePPGFromRGB,
  SAMPLES_TO_KEEP,
  MIN_SAMPLES_FOR_DETECTION,
} from './lib/ppg';
import type { SignalCombinationMode } from './components/SignalCombinationSelector';
import SignalCombinationSelector from './components/SignalCombinationSelector';

export default function Home() {
  const { videoRef, canvasRef, isRecording, setIsRecording, error } =
    useCamera();
  const [samples, setSamples] = useState<number[]>([]);
  const [apiResponse, setApiResponse] = useState<object | null>(null);
  const { valleys, heartRate, hrv } = usePPGFromSamples(samples);
  const [signalCombination, setSignalCombination] =
    useState<SignalCombinationMode>('default');

  const [backendStatus, setBackendStatus] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  type SegmentLabel = 'good' | 'bad';
  const [segmentLabel, setSegmentLabel] = useState<SegmentLabel>('good');
  const [segmentStatus, setSegmentStatus] = useState<string | null>(null);

  const [inferenceResult, setInferenceResult] = useState<{
    label: string | null;
    confidence: number;
    message?: string;
  } | null>(null);

  /* Addition for Additional work 1 and 2: new state and refs */
  const [labeledSegments, setLabeledSegments] = useState<{ ppgData: number[]; label: string }[]>([]);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const modelInputRef = useRef<HTMLInputElement>(null);
  const scalerInputRef = useRef<HTMLInputElement>(null);
  /* Addition END*/

  const samplesRef = useRef<number[]>([]);
  useEffect(() => {
    samplesRef.current = samples;
  }, [samples]);

  const INFERENCE_INTERVAL_MS = 2500;
  useEffect(() => {
    if (!isRecording) return;
    let cancelled = false;
    async function run() {
      const current = samplesRef.current;
      if (current.length < MIN_SAMPLES_FOR_DETECTION) return;
      const segment = current.slice(-SAMPLES_TO_KEEP);
      try {
        const res = await fetch('/api/infer-quality', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ppgData: segment }),
        });
        const data = await res.json();
        if (!cancelled) {
          setInferenceResult({
            label: data.label ?? null,
            confidence: data.confidence ?? 0,
            message: data.message ?? data.error ?? undefined,
          });
        }
      } catch {
        if (!cancelled) {
          setInferenceResult({
            label: null,
            confidence: 0,
            message: 'Request failed',
          });
        }
      }
    }
    run();
    const id = setInterval(run, INFERENCE_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [isRecording]);

  async function checkBackend() {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      setBackendStatus(
        data.ok ? 'Backend OK' : 'Backend returned unexpected data',
      );
    } catch (e) {
      setBackendStatus('Backend unreachable');
    }
  }

  async function sendLabeledSegment() {
    if (samples.length < MIN_SAMPLES_FOR_DETECTION) {
      setSegmentStatus('Need more samples (start recording first)');
      return;
    }
    setSegmentStatus(null);
    const ppgSegment = samples.slice(-SAMPLES_TO_KEEP);
    try {
      const res = await fetch('/api/save-labeled-segment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ppgData: ppgSegment, label: segmentLabel }),
      });
      const data = await res.json();
      if (data.success) setSegmentStatus(`Saved as ${segmentLabel}`);
      else setSegmentStatus('Error: ' + (data.error || 'Unknown'));
    } catch {
      setSegmentStatus('Error: request failed');
    }
  }

  async function saveRecord() {
    setSaveStatus(null);
    const record = {
      heartRate: { bpm: heartRate.bpm, confidence: heartRate.confidence },
      hrv: {
        sdnn: hrv?.sdnn ?? 0,
        confidence: hrv?.confidence ?? 0,
      },
      ppgData: samples.slice(-SAMPLES_TO_KEEP),
      timestamp: new Date().toISOString(),
    };
    try {
      const res = await fetch('/api/save-record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      });
      const data = await res.json();
      if (data.success) setSaveStatus('Saved');
      else setSaveStatus('Error: ' + (data.error || 'Unknown'));
    } catch (e) {
      setSaveStatus('Error: request failed');
    }
  }

  async function sendToApi() {
    const res = await fetch('/api/echo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        samples: samples.slice(-10),
        timestamp: Date.now(),
      }),
    });
    const data = await res.json();
    setApiResponse(data);
  }

  /* Additional work 1: new handlers*/
  function downloadLabeledJson() {
    if (labeledSegments.length === 0) return;
    const json = JSON.stringify(labeledSegments, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'labeled_records.json';
    a.click();
    URL.revokeObjectURL(url);
  }
  /* Additional work 1 END*/

  /* Additional work 2: new handler */
  async function handleUploadModel(modelFile: File | null, scalerFile: File | null) {
    if (!modelFile || !scalerFile) { setUploadStatus('Select both model and scaler files'); return; }
    setUploadStatus(null);
    try {
      const toBase64 = (f: File) => f.arrayBuffer().then((buf) => btoa(String.fromCharCode(...new Uint8Array(buf))));
      const model = await toBase64(modelFile);
      const scaler = await toBase64(scalerFile);
      const res = await fetch('/api/upload-model', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, scaler }) });
      const data = await res.json();
      setUploadStatus(res.ok && data.success ? 'Model uploaded' : (data.error || 'Upload failed'));
    } catch {
      setUploadStatus('Upload failed');
    }
  }
  /* Additional work 2: END */

  useEffect(() => {
    const video = videoRef.current;
    const c = canvasRef.current;
    if (!isRecording || !video || !c) return;

    const ctx = c.getContext('2d');
    if (!ctx) return;

    let running = true;
    function tick() {
      if (!running || !ctx) return;
      const v = videoRef.current;
      const c = canvasRef.current;
      if (!v?.srcObject || !v.videoWidth || !c) {
        requestAnimationFrame(tick);
        return;
      }
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      ctx.drawImage(v, 0, 0);
      const w = 10,
        h = 10;
      const x = (c.width - w) / 2;
      const y = (c.height - h) / 2;
      ctx.strokeStyle = 'red';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      const data = ctx.getImageData(x, y, w, h).data;
      let rSum = 0,
        gSum = 0,
        bSum = 0,
        pixelCount = 0;
      for (let i = 0; i < data.length; i += 4) {
        rSum += data[i];
        gSum += data[i + 1];
        bSum += data[i + 2];
        pixelCount += 1;
      }
      const ppgValue = computePPGFromRGB(
        rSum,
        gSum,
        bSum,
        pixelCount,
        signalCombination,
      );

      setSamples((prev) => [...prev.slice(-(SAMPLES_TO_KEEP - 1)), ppgValue]);

      requestAnimationFrame(tick);
    }
    tick();
    return () => {
      running = false;
    };
  }, [isRecording, signalCombination]);

  return (
    <main className="min-h-screen bg-white p-6">
      <div className="flex justify-center mb-6">
        <div className="bg-red-50 shadow-md rounded-lg p-4 flex itens-center justify-center">
          <FaHeart className="h-10 w-10 text-red-600" />
        </div>
      </div>
      <h1 className="text-3xl font-bold text-gray-700 text-center mb-4">PPG Heart-Rate Monitor</h1>
    
    <div className="mt-4 flex flex-col md:flex-row gap-4">
      <div className="md:w-1/2 bg-red-50 shadow-md rounded-lg p-4">
        <h2 className="text-xl font-semibold text-gray-700 mb-2 flex items-center gap-2">
          <FaCamera className="h-5 w-5 text-red-700"/>
          Camera</h2>
        <p className="text-sm text-gray-600 mb-4">Place your finger over the camera to measure heart rate, HRV, and signal quality.</p>
        <div className="w-full border border-red-200 bg-black min-h-[400px] flex items-center justify-center overflow-hidden rounded-lg">
          <video ref={videoRef} autoPlay muted playsInline className="hidden" />
          {isRecording ? (
            <canvas
              ref={canvasRef}
              className="w-full h-full min-h-[400px] object-contain"
            />
          ) : (
            <span className="text-gray-500 text-sm">
              Start recording to see camera
            </span>
          )}
        </div>
        <div className="flex items-center justify-center mt-4">
          <button
            onClick={() => setIsRecording((r) => !r)}
            className="px-4 py-2 bg-gray-600 hover:bg-grayl-700 text-white rounded-lg font-bold"
          >
            {isRecording ? 'Stop recording' : 'Start recording'}
          </button>
          {error && <p className="text-red-600 mt-2">{error}</p>}
        </div>
      </div>

      <div className="md:w-1/2 bg-red-50 shadow-md rounded-lg p-4">
        <h2 className='text-xl font-semibold text-gray-700 mb-2 flex items-center gap-2'> 
          <FaHeartbeat className="h-5 w-5 text-red-700"/>
          PPG Waveform & Signal Combination</h2>

        <ChartComponent
          ppgData={samples.slice(-SAMPLES_TO_KEEP)}
          valleys={valleys}
        />
        <SignalCombinationSelector
          value={signalCombination}
          onChange={setSignalCombination}
        />
        <div className="mt-2 flex gap-3 mb-4">
          <SimpleCard
            title="Heart rate"
            value={heartRate.bpm > 0 ? `${heartRate.bpm} bpm` : '--'}
          />
          <SimpleCard
            title="Confidence"
            value={
              heartRate.confidence > 0
                ? `${heartRate.confidence.toFixed(0)}%`
                : '--'
            }
          />
          <SimpleCard
            title="HRV"
            value={hrv.sdnn > 0 ? `${hrv.sdnn} ms` : '--'}
          />

          <SimpleCard
          title="Current PPG"
          value={samples[samples.length - 1]?.toFixed(1) ?? '-'}
        /></div>
      
        <div className="w-full">
          <SimpleCard
            title="Last 20"
            value={
              samples
                .slice(-20)
                .map((s) => s.toFixed(0))
                .join(', ') || '-'
            }
          /> 
        </div>
      </div>    
    </div>
      <div className="mt-4 flex flex-wrap gap-4">
      </div>
    
    {/* system actions */}
      <div className="mt-6 bg-red-50 shadow-md rounded-lg p-4">
        <h3 className="font-bold text-xl text-gray-700 mb-2 flex items-center gap-2">
          <FaDesktop className="h-5 w-5 text-red-700"/>
          System actions</h3>
        <p className="text-sm text-gray-600 mb-4">
          Use these controls to verify backend connectivity and save your surrent session data.
        </p>

        <div className="flex flex-wrap gap-4">
          <button
            onClick={checkBackend}
            className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg font-bold"
          >
            Check backend
          </button>
          <button
            onClick={saveRecord}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg font-bold"
          >
            <FaSave className="h-5 w-5"/>
            Save record
          </button>
          </div>
        </div>
        {backendStatus && <p className="mt-2 text-sm text-red-800">{backendStatus}</p>}
        {saveStatus && <p className="mt-2 text-sm text-red-800">{saveStatus}</p>}
      
      <div className="mt-6 flex flex-col md:flex-row gap-4">
        <div className="md:w-1/2 bg-red-50 shadow-md rounded-lg p-4">
          <h3 className="font-bold text-xl text-gray-700 mb-2 flex items-center gap-2">
            <FaDatabase className="h-5 w-5 text-red-700"/>
            Collect labeled data for Machine Learning</h3>
          <p className="text-sm text-gray-600 mb-2">
            Choose a label, watch the signal until it matches, then click Send to
            save this segment.
          </p>
          <div className="flex items-center gap-4 mb-2">
            <label className="flex items-center gap-2 text-gray-700 font-semibold">
              <input
                type="radio"
                name="segmentLabel"
                checked={segmentLabel === 'good'}
                onChange={() => setSegmentLabel('good')}
              />
              Good
            </label>
            <label className="flex items-center gap-2 text-gray-700 font-semibold">
              <input
                type="radio"
                name="segmentLabel"
                checked={segmentLabel === 'bad'}
                onChange={() => setSegmentLabel('bad')}
              />
              Bad
            </label>
          </div>
        <div className="mt-4 flex flex-wrap gap-4">
          <button
            onClick={sendLabeledSegment}
            className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg font-bold">
              Send labeled segment  {/* Assignment: Add "Download labeled_records.json" button here (Additional Work 1). */}
          </button>

          {segmentStatus && <p className="mt-2 text-sm">{segmentStatus}</p>}
          
          <button
            onClick={downloadLabeledJson}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg font-bold"
            disabled={labeledSegments.length === 0}
          >
            <FaDownload className="h-5 w-5"/>
            Download labeled_records.json
          </button>
        </div>
      </div>

        {/* Assignment: Add Upload model and scaler UI here (Additional Work 2). */}
        <div className="md:w-1/2 bg-red-50 shadow-md rounded-lg p-4">
          <h3 className="font-bold text-xl text-gray-700 mb-2 flex items-center gap-2">
            <FaSignal className="h-5 w-5 text-red-700"/>
            ML-based Signal quality</h3>
          
          <p className="text-sm text-gray-600 mb-2">
            Upload your trained model and scaler files to run inference on signal quality.
          </p>

          {/* model file box*/}
          <div className="mb-4">
            <label 
              htmlFor="model-upload"
              className="cursor-pointer inline-flex px-4 py-2 bg-gray-400 hover:bg-gray-700 text-white rounded-lg font-bold flex items-center gap-2">
                <FaFileUpload className="h-4 w-4" />
                Upload Model file</label>
            <input
              id="model-upload"
              type="file"
              accept=".joblib"
              className="hidden"
            />
            <span className="ml-4 text-sm text-gray-600">
              {modelInputRef.current?.files?.[0]
              ? modelInputRef.current.files[0].name
              : 'Not selected'}
            </span>
          </div>
          
          {/* scaler file box*/}
          <div className="mb-6">
            <label
              htmlFor="scaler-upload"
              className="cursor-pointer inline-flex px-4 py-2 bg-gray-400 hover:bg-gray-700 text-white rounded-lg font-bold flex items-center gap-2">
                <FaFileUpload className="h-4 w-4" />
                Upload Scaler file</label>
            <input
              id="scaler-upload"
              type="file"
              accept=".joblib"
              className="hidden"
            />
            <span className="ml-4 text-sm text-gray-600">
              {scalerInputRef.current?.files?.[0]
              ? scalerInputRef.current.files[0].name
              : 'Not selected'}
            </span>
          </div>

          {/* upload button*/}
          <button
            onClick={() =>
              handleUploadModel(
                modelInputRef.current?.files?.[0] ?? null,
                scalerInputRef.current?.files?.[0] ?? null
              )
            }
            className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg font-bold disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={
              !modelInputRef.current?.files?.[0] &&
              !scalerInputRef.current?.files?.[0]
            }
          > 
            Upload model and scaler
          </button>

          {uploadStatus && <p className="mt-2 text-sm">{uploadStatus}</p>}
        </div>
      </div>

          <div className="mt-2 text-sm">
            {inferenceResult?.message && (
              <p className="text-red-600">{inferenceResult.message}</p>
            )}
            {inferenceResult?.label ? (
              <p>
                Predicted: <strong>{inferenceResult.label}</strong>
                {inferenceResult.confidence > 0 &&
                  ` (${(inferenceResult.confidence * 100).toFixed(0)}% confidence)`}
              </p>
            ) : (
              <p className="text-red-600">
                {isRecording && samples.length < MIN_SAMPLES_FOR_DETECTION
                  ? 'Collecting samples…'
                    : '--'}
              </p>
            )}
        </div>
      </main>


  );
}
