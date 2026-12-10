process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres@localhost:5432/jobhunter_test";
process.env.ANTHROPIC_API_KEY = "test-key-not-used";
process.env.STORAGE_DIR = "/tmp/jobhunter-test-storage";
