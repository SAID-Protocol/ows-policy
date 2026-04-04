#!/usr/bin/env node
/**
 * SAID OWS Policy CLI
 * 
 * Reads JSON from stdin, evaluates policy, outputs JSON to stdout.
 * This is the interface OWS expects for custom executable policies.
 * 
 * Usage:
 *   echo '{"signerAddress":"4yNv...","amountUSD":50}' | ts-node cli.ts
 *   echo '{"signerAddress":"4yNv...","amountUSD":50}' | node dist/cli.js
 */

import { SAIDPolicy } from "./src/policy";

async function main() {
  let input = "";
  
  process.stdin.setEncoding("utf8");
  
  for await (const chunk of process.stdin) {
    input += chunk;
  }
  
  if (!input.trim()) {
    console.error("Error: No input provided. Pass JSON via stdin.");
    console.error('Example: echo \'{"signerAddress":"4yNv...","amountUSD":50}\' | node cli.js');
    process.exit(1);
  }
  
  try {
    const request = JSON.parse(input);
    
    if (!request.signerAddress) {
      console.error("Error: Missing required field: signerAddress");
      process.exit(1);
    }
    
    const policy = new SAIDPolicy({
      requireVerified: false,
      useDynamicLimits: true,
    });
    
    const result = await policy.evaluate(request);
    
    // Output JSON result
    console.log(JSON.stringify(result, null, 2));
    
    // If transaction would be allowed, record the spend
    if (result.allowed && request.amountUSD) {
      policy.recordSpend(request.signerAddress, request.amountUSD);
    }
    
    process.exit(result.allowed ? 0 : 1);
    
  } catch (error) {
    console.error("Error:", error instanceof Error ? error.message : String(error));
    process.exit(2);
  }
}

main();
