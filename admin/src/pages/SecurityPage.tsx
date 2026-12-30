import { useCallback, useEffect, useState } from "react";
import { Fingerprint, QrCode, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  webauthnService,
  resolveRpId,
  type WebAuthnCredentialResponse,
} from "../services/webauthnService";
import { useAuth } from "../contexts/AuthContext";

/**
 * 이 기기에 패스키를 등록해 두는 화면.
 *
 * 한 번 등록하면 다음부터 로그인 화면에서 Face ID 한 번으로 들어온다.
 * 구글 계정 선택을 거치지 않으므로, 개인 계정으로 front 를 쓰는 중에도
 * admin 에 바로 들어올 수 있다.
 */

/** 기기 이름 기본값. 목록에서 어느 기기인지 알아볼 수 있을 정도면 된다. */
function guessDeviceName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Mac/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "이 기기";
}

function SecurityPage() {
  const { adminUser } = useAuth();
  const [credentials, setCredentials] = useState<WebAuthnCredentialResponse[]>(
    []
  );
  const [deviceName, setDeviceName] = useState(guessDeviceName);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setCredentials(await webauthnService.getCredentials());
    } catch {
      setError("등록된 패스키를 불러오지 못했습니다.");
    }
  }, []);

  useEffect(() => {
    void webauthnService.hasPlatformAuthenticator().then(setSupported);
    void load();
  }, [load]);

  const handleRegister = async (crossDevice: boolean) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const created = await webauthnService.register(
        deviceName.trim() || guessDeviceName(),
        crossDevice
      );
      setDone(`«${created.deviceName}» 에 패스키를 등록했습니다.`);
      await load();
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name === "NotAllowedError" || name === "AbortError") {
        setError("등록이 취소되었습니다.");
      } else if (name === "InvalidStateError") {
        setError("이 기기에는 이미 패스키가 등록되어 있습니다.");
      } else {
        setError("패스키 등록에 실패했습니다.");
        console.error(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (c: WebAuthnCredentialResponse) => {
    if (!window.confirm(`«${c.deviceName}» 의 패스키를 삭제하시겠습니까?`))
      return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await webauthnService.deleteCredential(c.id);
      await load();
    } catch {
      setError("패스키 삭제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">보안</h1>
        <p className="text-sm text-muted-foreground">
          패스키를 등록해 두면 구글 계정 선택 없이 생체인증으로 바로 들어옵니다.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Fingerprint className="h-4 w-4" />이 기기에 패스키 등록
          </CardTitle>
          <CardDescription>
            {adminUser
              ? `${adminUser.email} 계정에 등록됩니다.`
              : "로그인한 계정에 등록됩니다."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {supported === false && (
            <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
              이 기기에서는 생체인증을 쓸 수 없습니다. Face ID · Touch ID ·
              Windows Hello 가 있는 기기에서 등록해주세요.
            </div>
          )}
          {error && (
            <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}
          {done && (
            <div className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {done}
            </div>
          )}

          <input
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            maxLength={30}
            placeholder="기기 이름"
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          />

          <div className="flex flex-wrap gap-2">
            <Button
              className="flex-1"
              onClick={() => handleRegister(false)}
              disabled={busy || supported === false}
            >
              <Fingerprint className="mr-1 h-4 w-4" />
              {busy ? "처리 중..." : "이 기기에 등록"}
            </Button>
            {/* 맥에서 아이폰에 패스키를 심을 때 쓴다. 브라우저가 QR 을 띄운다. */}
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => handleRegister(true)}
              disabled={busy}
            >
              <QrCode className="mr-1 h-4 w-4" />
              다른 기기에 등록
            </Button>
          </div>

          <div className="space-y-1 text-xs text-muted-foreground">
            <p>
              <strong className="text-foreground">다른 기기에 등록</strong> 을
              누르면 QR 코드가 뜹니다. 아이폰 카메라로 찍고 Face ID 를 하면
              아이폰에 패스키가 저장됩니다. 맥에서 등록한 패스키가 아이폰에
              동기화되지 않았을 때 이 방법을 쓰세요.
            </p>
            <p>
              패스키는 <code>{resolveRpId()}</code> 에 등록됩니다. 루트
              도메인이라 front 와 admin 양쪽에서 같은 패스키가 통합니다.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            등록된 패스키 ({credentials.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {credentials.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              아직 등록된 패스키가 없습니다.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {credentials.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {c.deviceName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      등록 {new Date(c.createdAt).toLocaleDateString("ko-KR")}
                      {c.lastUsedAt
                        ? ` · 마지막 사용 ${new Date(
                            c.lastUsedAt
                          ).toLocaleDateString("ko-KR")}`
                        : " · 사용 기록 없음"}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0 text-destructive hover:text-destructive"
                    onClick={() => handleDelete(c)}
                    disabled={busy}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default SecurityPage;
