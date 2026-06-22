$ErrorActionPreference = 'Stop'

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$CircuitName = 'zkid_identity_v0'
$CircuitFile = Join-Path $RepoRoot "zkid\circuits\$CircuitName.circom"
$OutDir = Join-Path $RepoRoot "zkid\artifacts\$CircuitName"
$Snarkjs = Join-Path $RepoRoot 'backend\node_modules\.bin\snarkjs.cmd'

if (-not (Get-Command circom -ErrorAction SilentlyContinue)) {
  throw 'circom is not installed. Install the Rust circom compiler first: https://docs.circom.io/getting-started/installation/'
}
if (-not (Test-Path $Snarkjs)) {
  throw "snarkjs not found at $Snarkjs. Run npm install in backend."
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

Write-Host "Compiling $CircuitFile"
circom $CircuitFile --r1cs --wasm --sym -o $OutDir

$R1cs = Join-Path $OutDir "$CircuitName.r1cs"
$Ptau0 = Join-Path $OutDir 'pot12_0000.ptau'
$Ptau1 = Join-Path $OutDir 'pot12_0001.ptau'
$PtauFinal = Join-Path $OutDir 'pot12_final.ptau'
$Zkey0 = Join-Path $OutDir "${CircuitName}_0000.zkey"
$ZkeyFinal = Join-Path $OutDir "${CircuitName}_final.zkey"
$VerificationKey = Join-Path $OutDir 'verification_key.json'

Write-Host 'Preparing Powers of Tau (dev contribution, not final trusted ceremony)'
& $Snarkjs powersoftau new bn128 12 $Ptau0 -v
& $Snarkjs powersoftau contribute $Ptau0 $Ptau1 --name='Iswi-Linc dev contribution' -v -e='iswi-linc-dev-seed'
& $Snarkjs powersoftau prepare phase2 $Ptau1 $PtauFinal -v

Write-Host 'Running Groth16 setup'
& $Snarkjs groth16 setup $R1cs $PtauFinal $Zkey0
& $Snarkjs zkey contribute $Zkey0 $ZkeyFinal --name='Iswi-Linc zkid identity v0 dev contribution' -v -e='iswi-linc-zkid-v0-seed'
& $Snarkjs zkey export verificationkey $ZkeyFinal $VerificationKey

Write-Host "Artifacts written to $OutDir"
Write-Host "Verification key: $VerificationKey"
