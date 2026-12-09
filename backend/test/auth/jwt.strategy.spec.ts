import { JwtStrategy } from "../../src/auth/jwt.strategy";

describe('JwtStrategy', () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...ORIGINAL_ENV };
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  describe('constructor', () => {
    it('should instantiate successfully when JWT_SECRET environment variable is defined', () => {
      process.env.JWT_SECRET = 'CustomProductionSecretKey';

      const strategy = new JwtStrategy();

      expect(strategy).toBeDefined();
      expect(strategy).toBeInstanceOf(JwtStrategy);
    });

    it('should fallback to default secret key when JWT_SECRET is undefined', () => {
      delete process.env.JWT_SECRET;

      const strategy = new JwtStrategy();

      expect(strategy).toBeDefined();
      expect(strategy).toBeInstanceOf(JwtStrategy);
    });
  });

  describe('validate', () => {
    it('should map JWT payload (sub and email) into ActiveUser object', async () => {
      const strategy = new JwtStrategy();
      const mockPayload = {
        sub: 'user-uuid-9999',
        email: 'admin@clinic.com',
      };

      const result = await strategy.validate(mockPayload);

      expect(result).toEqual({
        userId: 'user-uuid-9999',
        email: 'admin@clinic.com',
      });
    });
  });
});
