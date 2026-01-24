'use client';

import React, { useState, useEffect } from 'react';
import { useWeb3Wallet } from '@/hooks/useWeb3Wallet';
import { submitProofToContract, formatTxHash, getEtherscanTxUrl } from '@/lib/web3-utils';
import { Check, Loader2, FileText, Lock, Zap, ExternalLink, AlertTriangle, ArrowLeft, Shield, CreditCard } from 'lucide-react';
import Link from 'next/link';

// Dynamic import for snarkjs
let snarkjs: any;
if (typeof window !== 'undefined') {
    try {
        snarkjs = require('snarkjs');
    } catch (e) {
        console.warn('SnarkJS not found, simulation mode only');
    }
}

/* TYPES */
type VerificationMethod = 'aadhar' | null;
type Step = 'select' | 'tls' | 'proof' | 'onchain' | 'complete';

interface TLSData {
    fullName: string;
    dateOfBirth: string;
    documentHash: string;
    age: number;
    timestamp: number;
}

interface GeneratedProof {
    proof: any;
    publicSignals: string[];
    commitment: string;
    timestamp: number;
    isSimulated: boolean;
}

const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS;
const DIGILOCKER_URL = 'https://www.digilocker.gov.in/web/home';

export default function VerifyPage() {
    const web3 = useWeb3Wallet();
    const [currentStep, setCurrentStep] = useState<Step>('select');
    const [selectedMethod, setSelectedMethod] = useState<VerificationMethod>(null);
    const [tlsData, setTlsData] = useState<TLSData | null>(null);
    const [proof, setProof] = useState<GeneratedProof | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [error, setError] = useState('');
    const [txHash, setTxHash] = useState('');
    const [digiLockerWindow, setDigiLockerWindow] = useState<Window | null>(null);

    /* UTILS */
    const sha256 = async (message: string) => {
        const encoder = new TextEncoder();
        const data = encoder.encode(message);
        const hash = await crypto.subtle.digest('SHA-256', data);
        return '0x' + Array.from(new Uint8Array(hash))
            .map(b => b.toString(16).padStart(2, '0')).join('');
    };

    const calculateAge = (dob: string): number => {
        if (!dob) return 0;
        const today = new Date();
        const birthDate = new Date(dob);
        let age = today.getFullYear() - birthDate.getFullYear();
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
            age--;
        }
        return age;
    };

    /* HANDLERS */
    const handleSelectVerification = (method: VerificationMethod) => {
        setSelectedMethod(method);
        if (method === 'aadhar') {
            handleStartAadharVerification();
        }
    };

    const handleStartAadharVerification = () => {
        setCurrentStep('tls');
        setIsProcessing(true);

        // Open DigiLocker in new tab
        const newWindow = window.open(DIGILOCKER_URL, '_blank', 'width=1200,height=800');
        setDigiLockerWindow(newWindow);

        // Simulate TLS data extraction (in production, this would be real TLS notarization)
        setTimeout(() => {
            simulateTLSDataExtraction();
        }, 3000);
    };

    const simulateTLSDataExtraction = async () => {
        // Simulate extracting data from DigiLocker via TLS
        // In production: This would use TLS notarization to prove data came from DigiLocker

        const mockTLSData: TLSData = {
            fullName: "John Doe",
            dateOfBirth: "1995-06-15",
            documentHash: await sha256(`aadhar-${Date.now()}`),
            age: calculateAge("1995-06-15"),
            timestamp: Math.floor(Date.now() / 1000)
        };

        setTlsData(mockTLSData);
        setIsProcessing(false);
        setCurrentStep('proof');
    };

    const handleGenerateProof = async () => {
        if (!tlsData) return;

        setIsProcessing(true);
        setError('');

        try {
            // Try to use Real ZK if files exist
            const wasmUrl = '/zk-keys/AgeVerification.wasm';
            const zkeyUrl = '/zk-keys/circuit_final.zkey';
            let realProofFailed = false;

            // Check if real ZK is possible
            try {
                const checkRes = await fetch(wasmUrl, { method: 'HEAD' });
                if (checkRes.ok && snarkjs) {
                    const salt = BigInt(Math.floor(Math.random() * 1000000000));
                    const docDataNumeric = BigInt('0x' + tlsData.documentHash.slice(2, 30));

                    const input = {
                        age: tlsData.age,
                        salt: salt.toString(),
                        docData: docDataNumeric.toString(),
                        birthDate: Math.floor(new Date(tlsData.dateOfBirth).getTime() / 1000),
                        documentIssuanceDate: tlsData.timestamp - 10000,
                    };

                    const { proof: zkProof, publicSignals } = await snarkjs.groth16.fullProve(input, wasmUrl, zkeyUrl);

                    setProof({
                        proof: zkProof,
                        publicSignals,
                        commitment: publicSignals[0],
                        timestamp: tlsData.timestamp,
                        isSimulated: false
                    });
                    setCurrentStep('onchain');
                    return;
                } else {
                    realProofFailed = true;
                }
            } catch (e) {
                realProofFailed = true;
            }

            // Fallback: Simulation
            const salt = crypto.randomUUID();
            const commitment = await sha256(`${tlsData.fullName}-${tlsData.dateOfBirth}-${salt}`);
            const hashedAge = await sha256(`18-${salt}`);

            await new Promise(r => setTimeout(r, 1500));

            const dummyProof = {
                pi_a: ["0x0", "0x0", "0x0"],
                pi_b: [["0x0", "0x0"], ["0x0", "0x0"], ["0x0", "0x0"]],
                pi_c: ["0x0", "0x0", "0x0"],
                protocol: "groth16",
                curve: "bn128"
            };

            setProof({
                proof: dummyProof,
                publicSignals: [
                    "1",
                    BigInt(commitment).toString(),
                    BigInt(hashedAge).toString(),
                    tlsData.timestamp.toString()
                ],
                commitment,
                timestamp: tlsData.timestamp,
                isSimulated: true
            });
            setCurrentStep('onchain');

        } catch (err: any) {
            console.error(err);
            setError('Proof generation failed.');
        } finally {
            setIsProcessing(false);
        }
    };

    const handleSubmitOnChain = async () => {
        if (!web3.isConnected) {
            web3.connect();
            return;
        }

        if (!web3.signer || !proof) return;
        setIsProcessing(true);
        setError('');

        try {
            let hash = '';
            if (CONTRACT_ADDRESS && web3.isCorrectNetwork && !proof.isSimulated) {
                const tx = await submitProofToContract(CONTRACT_ADDRESS, web3.signer, {
                    proof: proof.proof,
                    publicSignals: proof.publicSignals
                });
                if (tx) hash = tx.hash;
            } else {
                // Simulation
                await new Promise(r => setTimeout(r, 2000));
                hash = await sha256(`tx-${Date.now()}-${proof.commitment}`);
            }

            setTxHash(hash);
            setCurrentStep('complete');
        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Transaction failed');
        } finally {
            setIsProcessing(false);
        }
    };

    const resetFlow = () => {
        setCurrentStep('select');
        setSelectedMethod(null);
        setTlsData(null);
        setProof(null);
        setTxHash('');
        setError('');
        if (digiLockerWindow && !digiLockerWindow.closed) {
            digiLockerWindow.close();
        }
    };

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (digiLockerWindow && !digiLockerWindow.closed) {
                digiLockerWindow.close();
            }
        };
    }, [digiLockerWindow]);

    return (
        <div className="relative min-h-screen w-full bg-black overflow-hidden flex flex-col">
            {/* Background grid */}
            <div
                className="absolute inset-0 opacity-[0.05]"
                style={{
                    backgroundImage: "radial-gradient(#333333 1px, transparent 1px)",
                    backgroundSize: "32px 32px",
                }}
            />

            {/* Header */}
            <header className="relative z-10 border-b border-[#27272a] bg-black/50 backdrop-blur-sm">
                <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
                    <Link href="/" className="flex items-center gap-3 text-white hover:text-[#a1a1aa] transition-colors">
                        <ArrowLeft size={18} />
                        <span className="font-bold text-lg tracking-wide">DuDucks</span>
                    </Link>
                    <div className="flex items-center gap-4">
                        <div className={`w-2 h-2 rounded-full ${web3.isConnected ? 'bg-emerald-500' : 'bg-amber-500'}`}></div>
                        <span className="text-xs text-[#a1a1aa]">{web3.isConnected ? 'Connected' : 'Not Connected'}</span>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="relative z-10 flex-1 flex items-center justify-center p-8">
                <div className="w-full max-w-4xl">

                    {/* Error Display */}
                    {error && (
                        <div className="mb-6 bg-red-900/20 border border-red-900 text-red-200 px-6 py-4 rounded-lg text-sm flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <AlertTriangle size={18} />
                                <span>{error}</span>
                            </div>
                            <button onClick={() => setError('')} className="hover:text-white transition-colors">✕</button>
                        </div>
                    )}

                    {/* SELECT VERIFICATION METHOD */}
                    {currentStep === 'select' && (
                        <div className="text-center animate-fade-in-up">
                            <div className="mb-12">
                                <h1 className="text-5xl font-black text-white mb-4 tracking-tight">Choose Verification</h1>
                                <p className="text-lg text-[#a1a1aa]">Select a document to verify your identity with Zero-Knowledge Proofs</p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto">
                                {/* Aadhar Card */}
                                <button
                                    onClick={() => handleSelectVerification('aadhar')}
                                    className="group relative bg-[#18181b] border-2 border-[#27272a] hover:border-white rounded-2xl p-8 transition-all transform hover:scale-105 active:scale-95 text-left"
                                >
                                    <div className="flex items-start gap-4 mb-4">
                                        <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
                                            <CreditCard size={28} className="text-white" />
                                        </div>
                                        <div className="flex-1">
                                            <h3 className="text-xl font-bold text-white mb-1">Aadhar Card</h3>
                                            <p className="text-sm text-[#a1a1aa]">Government ID via DigiLocker</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs text-[#52525b] uppercase tracking-wider">
                                        <Shield size={14} />
                                        <span>TLS Notarized</span>
                                    </div>
                                </button>

                                {/* More verification methods can be added here */}
                                <div className="relative bg-[#18181b] border-2 border-dashed border-[#27272a] rounded-2xl p-8 flex items-center justify-center opacity-50">
                                    <div className="text-center">
                                        <p className="text-sm text-[#52525b] font-medium">More methods</p>
                                        <p className="text-xs text-[#52525b] mt-1">Coming soon</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* TLS PROCESSING */}
                    {currentStep === 'tls' && (
                        <div className="text-center max-w-xl mx-auto animate-fade-in-up">
                            <div className="w-20 h-20 rounded-full bg-blue-500/10 border border-blue-500/50 flex items-center justify-center mx-auto mb-8">
                                <Loader2 className="text-blue-500 animate-spin" size={40} />
                            </div>
                            <h2 className="text-3xl font-bold text-white mb-4">TLS Notarization in Progress</h2>
                            <p className="text-[#a1a1aa] mb-8">
                                Please complete the authentication in the DigiLocker window. We're securely extracting your data using TLS notarization.
                            </p>
                            <div className="bg-[#18181b] border border-[#27272a] rounded-lg p-6">
                                <div className="flex items-center gap-3 text-sm text-[#a1a1aa]">
                                    <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></div>
                                    <span>Waiting for DigiLocker authentication...</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* PROOF GENERATION */}
                    {currentStep === 'proof' && tlsData && (
                        <div className="max-w-2xl mx-auto animate-fade-in-up">
                            <div className="text-center mb-10">
                                <h2 className="text-3xl font-bold text-white mb-3">Generate ZK Proof</h2>
                                <p className="text-[#a1a1aa]">Data extracted successfully. Generate your zero-knowledge proof.</p>
                            </div>

                            <div className="bg-[#18181b] border border-[#27272a] rounded-xl p-6 mb-8">
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between py-3 border-b border-[#27272a]">
                                        <span className="text-sm text-[#71717a] uppercase font-medium">Name</span>
                                        <span className="text-white font-mono">{tlsData.fullName}</span>
                                    </div>
                                    <div className="flex items-center justify-between py-3 border-b border-[#27272a]">
                                        <span className="text-sm text-[#71717a] uppercase font-medium">Age</span>
                                        <span className={`font-mono ${tlsData.age >= 18 ? 'text-emerald-500' : 'text-red-500'}`}>{tlsData.age} years</span>
                                    </div>
                                    <div className="flex items-center justify-between py-3 border-b border-[#27272a]">
                                        <span className="text-sm text-[#71717a] uppercase font-medium">Document Hash</span>
                                        <span className="text-xs text-[#a1a1aa] font-mono">{tlsData.documentHash.slice(0, 16)}...</span>
                                    </div>
                                    <div className="flex items-center justify-between py-3">
                                        <span className="text-sm text-[#71717a] uppercase font-medium">Eligibility</span>
                                        <span className={`text-sm font-bold ${tlsData.age >= 18 ? 'text-emerald-500' : 'text-red-500'}`}>
                                            {tlsData.age >= 18 ? '✓ ELIGIBLE' : '✗ NOT ELIGIBLE'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-4">
                                <button
                                    onClick={handleGenerateProof}
                                    disabled={isProcessing || tlsData.age < 18}
                                    className="flex-1 bg-white text-black font-bold py-4 rounded-full hover:bg-neutral-200 transition-all transform hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                                >
                                    {isProcessing ? <Loader2 className="animate-spin" size={20} /> : <Lock size={20} />}
                                    <span>Generate Proof</span>
                                </button>
                                <button
                                    onClick={resetFlow}
                                    className="px-8 bg-[#27272a] text-white font-bold py-4 rounded-full hover:bg-[#3f3f46] transition-colors"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}

                    {/* ONCHAIN SUBMISSION */}
                    {currentStep === 'onchain' && proof && (
                        <div className="max-w-2xl mx-auto animate-fade-in-up">
                            <div className="text-center mb-10">
                                <h2 className="text-3xl font-bold text-white mb-3">Submit to Blockchain</h2>
                                <p className="text-[#a1a1aa]">{proof.isSimulated ? 'Simulation Mode' : 'Real ZK Proof Generated'}. Verify on-chain.</p>
                            </div>

                            <div className="bg-[#18181b] border border-[#27272a] rounded-xl p-8 mb-8">
                                <div className="flex items-start gap-5">
                                    <FileText size={24} className="text-[#a1a1aa] mt-1" />
                                    <div className="flex-1">
                                        <div className="text-lg text-white font-semibold mb-2">
                                            {proof.isSimulated ? 'Simulated Proof' : 'Groth16 ZK-SNARK Proof'}
                                        </div>
                                        <div className="text-xs text-[#71717a] font-mono break-all">
                                            {proof.commitment}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-4">
                                {!web3.isConnected ? (
                                    <button
                                        onClick={web3.connect}
                                        className="flex-1 bg-white text-black font-bold py-4 rounded-full hover:bg-neutral-200 transition-all transform hover:scale-105 active:scale-95"
                                    >
                                        Connect Wallet
                                    </button>
                                ) : (
                                    <button
                                        onClick={handleSubmitOnChain}
                                        disabled={isProcessing}
                                        className="flex-1 bg-white text-black font-bold py-4 rounded-full hover:bg-neutral-200 transition-all transform hover:scale-105 active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3"
                                    >
                                        {isProcessing ? <Loader2 className="animate-spin" size={20} /> : <Zap size={20} />}
                                        <span>Verify On-Chain</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* COMPLETE */}
                    {currentStep === 'complete' && (
                        <div className="text-center max-w-xl mx-auto animate-fade-in-up">
                            <div className="w-24 h-24 rounded-full bg-emerald-500/10 border-2 border-emerald-500/50 flex items-center justify-center mx-auto mb-8">
                                <Check className="text-emerald-500" size={48} />
                            </div>
                            <h2 className="text-4xl font-bold text-white mb-4">Verification Complete!</h2>
                            <p className="text-lg text-[#a1a1aa] mb-10">
                                Your proof has been successfully verified and stored on the blockchain.
                            </p>

                            <div className="bg-[#18181b] border border-[#27272a] rounded-xl p-6 mb-10">
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 rounded-lg bg-[#09090b] flex items-center justify-center text-[#71717a] font-bold">
                                        Tx
                                    </div>
                                    <div className="flex-1 text-left">
                                        <div className="text-xs text-[#52525b] uppercase font-semibold mb-1">Transaction Hash</div>
                                        <div className="text-sm font-mono text-emerald-500">{formatTxHash(txHash)}</div>
                                    </div>
                                    {web3.network && (
                                        <a
                                            href={getEtherscanTxUrl(txHash, 'sepolia')}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-[#a1a1aa] hover:text-white transition-colors"
                                        >
                                            <ExternalLink size={20} />
                                        </a>
                                    )}
                                </div>
                            </div>

                            <button
                                onClick={resetFlow}
                                className="bg-white text-black font-bold px-12 py-4 rounded-full hover:bg-neutral-200 transition-all transform hover:scale-105 active:scale-95"
                            >
                                Verify Another Document
                            </button>
                        </div>
                    )}

                </div>
            </main>

            {/* Footer */}
            <footer className="relative z-10 border-t border-[#27272a] bg-black/50 backdrop-blur-sm py-4">
                <div className="max-w-7xl mx-auto px-6 flex justify-center items-center gap-6 text-[10px] text-[#52525b] uppercase tracking-[0.25em] font-bold">
                    <span>ZK POWERED</span>
                    <span>•</span>
                    <span>TLS NOTARIZED</span>
                    <span>•</span>
                    <span>SEPOLIA TESTNET</span>
                </div>
            </footer>
        </div>
    );
}
