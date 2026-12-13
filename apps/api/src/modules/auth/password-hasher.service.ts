import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';

// OWASP recommended Argon2id baseline parameters
@Injectable()
export class PasswordHasherService {
  private dummyHashPromise: Promise<string> | null = null;

  async hash(plainPassword: string): Promise<string> {
    return argon2.hash(plainPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  }

  async verify(storedHash: string, plainPassword: string): Promise<boolean> {
    try {
      return await argon2.verify(storedHash, plainPassword);
    } catch {
      return false;
    }
  }

  async verifyDummy(plainPassword: string): Promise<void> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = this.hash('DummyConstantTimeVerification!2026');
    }
    const dummyHash = await this.dummyHashPromise;
    await this.verify(dummyHash, plainPassword);
  }
}
