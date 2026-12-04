# Deployed WASM artifact

This directory holds the exact bytecode deployed to Stellar Testnet.

| | |
|---|---|
| Contract | `CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3` |
| Network | Stellar Testnet |
| Deployed | 2026-12-04 11:27:02 UTC |
| WASM size | 28,853 bytes |
| WASM SHA-256 | `83f8ce7b35c32867d6fb697a3f891a105b6924dc3e23814ea4a5b5c584766bf5` |
| Deploy tx | [`cd9cae56…2d2b0a8e15`](https://stellar.expert/explorer/testnet/tx/cd9cae569a9a2172df51b272e395686878ec082ab7feb52fa4d6228d2b0a8e15) |
| WASM upload tx | [`6a982b8a…47632884`](https://stellar.expert/explorer/testnet/tx/6a982b8a200f81bbe6f716208f621265612c1dd7a1f1978304ec2c6347632884) |

## Reproduce

```bash
rustup target add wasm32v1-none
cargo build --target wasm32v1-none --release
```

The deployed artifact was built with plain cargo, Rust 1.98.0, target
`wasm32v1-none`. `stellar contract build` applies an additional optimizer and
produces a different, smaller WASM; use plain cargo when checking the deployed
hash.

## Verify

```bash
cd contracts/soroban/artifacts
sha256sum -c SHA256SUMS
```

On PowerShell:

```powershell
Get-FileHash .\initai_spatial_attestation.wasm -Algorithm SHA256
```

The hash must equal `83f8ce7b35c32867d6fb697a3f891a105b6924dc3e23814ea4a5b5c584766bf5`.
