import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { type AppConfigService } from "../../src/config/app-config.service";
import { S3StorageService } from "../../src/storage/s3-storage.service";
import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";

jest.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: jest.fn(async () => "https://storage.example.com/signed"),
}));

const signMock = jest.mocked(getSignedUrl);

function createService() {
  const storage = { presignExpiresSeconds: 900 };
  // Test doubles: the constructor reads only `storage`, presign reads only the "storage" group.
  const appConfig = {
    storage: {
      endpoint: "http://localhost:9000",
      region: "us-east-1",
      accessKeyId: "key",
      secretAccessKey: "secret",
      bucket: "bucket",
      forcePathStyle: true,
    },
  } as unknown as AppConfigService;
  const settings = { get: () => storage } as unknown as SystemSettingsService;
  return { service: new S3StorageService(appConfig, settings), storage };
}

function lastExpiresIn(): number | undefined {
  return signMock.mock.calls.at(-1)?.[2]?.expiresIn;
}

describe("S3StorageService presign lifetime", () => {
  beforeEach(() => {
    signMock.mockClear();
  });

  it("uses the storage setting when the caller passes no lifetime", async () => {
    const { service } = createService();

    await service.createPresignedUploadUrl({ key: "a.txt", contentType: "text/plain" });
    expect(lastExpiresIn()).toBe(900);

    await service.createPresignedDownloadUrl({ key: "a.txt" });
    expect(lastExpiresIn()).toBe(900);
  });

  it("follows a changed setting without a restart", async () => {
    const { service, storage } = createService();
    storage.presignExpiresSeconds = 120;

    const result = await service.createPresignedDownloadUrl({ key: "a.txt" });

    expect(lastExpiresIn()).toBe(120);
    expect(result.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 120_000);
  });

  it("lets an explicit lifetime win over the setting", async () => {
    const { service } = createService();

    await service.createPresignedUploadUrl({
      key: "a.txt",
      contentType: "text/plain",
      expiresInSeconds: 60,
    });

    expect(lastExpiresIn()).toBe(60);
  });
});
