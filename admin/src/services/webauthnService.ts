import api from "./api";

/**
 * Admin 패스키(WebAuthn) 로그인.
 *
 * admin 은 dev.openrun@gmail.com (system_admins 의 유일한 계정) 으로만 들어갈 수
 * 있다. 그런데 평소 쓰는 구글 계정은 front 쪽 개인 계정이라, admin 에 들어갈
 * 때마다 구글 계정 선택을 거쳐야 했다. 자주 들어가지 않으니 더 번거롭다.
 *
 * 패스키는 "이 계정 본인임" 을 기기가 증명하므로 구글을 거치지 않는다.
 * Face ID 한 번이면 끝이고 계정 선택 화면도 없다.
 *
 * 서버는 손댄 게 없다. API 와 front 에 이미 구현돼 있던 것을 그대로 쓴다.
 * 운영 설정의 rp-id 가 루트 도메인(openrun.app)이라 서브도메인인 admin 에서도
 * 같은 패스키가 통한다. front.openrun.app 으로 좁혀져 있었다면 못 썼을 것이다.
 */

export interface WebAuthnChallengeResponse {
  challenge: string;
  rpId: string;
  rpName: string;
  userId: string;
  userName: string;
  userDisplayName: string;
  timeout: number;
}

export interface WebAuthnCredentialResponse {
  id: number;
  deviceName: string;
  transports: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface WebAuthnLoginResponse {
  customToken: string;
  userId: number;
  userName: string;
  email: string;
}

function base64URLToBuffer(base64url: string): ArrayBuffer {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function bufferToBase64URL(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

/**
 * 이 화면에서 쓸 RP ID.
 *
 * 로그인은 아직 인증 전이라 서버에 challenge 를 물을 수 없어 직접 정해야 한다.
 * 운영에서는 루트 도메인이어야 서브도메인 간에 통하고, 로컬에서는 localhost 다.
 * front 쪽은 "openrun.app" 이 그대로 박혀 있어 로컬에서 쓸 수 없는데, 여기서는
 * 호스트에서 끌어내 그 문제를 만들지 않는다.
 */
export function resolveRpId(): string {
  const host = window.location.hostname;
  return host === "openrun.app" || host.endsWith(".openrun.app")
    ? "openrun.app"
    : host;
}

export const webauthnService = {
  /** 이 브라우저가 패스키를 다루는가. */
  isSupported(): boolean {
    return (
      typeof window !== "undefined" &&
      window.PublicKeyCredential !== undefined &&
      navigator.credentials !== undefined
    );
  },

  /** 기기에 플랫폼 인증기(Face ID / Touch ID / 윈도우 Hello)가 있는가. */
  async hasPlatformAuthenticator(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      return false;
    }
  },

  /** 등록된 패스키 목록. 로그인 뒤에만 쓸 수 있다. */
  async getCredentials(): Promise<WebAuthnCredentialResponse[]> {
    const res = await api.get<WebAuthnCredentialResponse[]>(
      "/webauthn/credentials"
    );
    return res.data;
  },

  async deleteCredential(id: number): Promise<void> {
    await api.delete(`/webauthn/credentials/${id}`);
  },

  /**
   * 패스키를 등록한다. 로그인한 상태에서만 가능하다.
   * 서버가 누구에게 등록할지는 토큰으로 판단하므로, 지금 로그인한 계정에 붙는다.
   *
   * @param crossDevice 다른 기기에 등록할지 여부.
   *
   *   끄면(기본) 지금 보고 있는 기기의 내장 인증기에만 등록한다.
   *   켜면 브라우저가 "다른 기기 사용" 과 QR 을 띄워, 맥에서 아이폰에 패스키를
   *   심을 수 있다.
   *
   *   처음에는 authenticatorAttachment 를 "platform" 으로 못박아 뒀는데, 그러면
   *   지금 기기 말고는 등록할 길이 없다. 맥에서 등록한 패스키가 iCloud 키체인에
   *   동기화되지 않은 경우(크롬 프로필에 저장된 경우 등) 아이폰에서 들어갈
   *   방법이 사라진다. 그래서 선택할 수 있게 열어 둔다.
   */
  async register(
    deviceName: string,
    crossDevice = false
  ): Promise<WebAuthnCredentialResponse> {
    const challenge = (
      await api.post<WebAuthnChallengeResponse>("/webauthn/register/options")
    ).data;

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: base64URLToBuffer(challenge.challenge),
        rp: { name: challenge.rpName, id: challenge.rpId },
        user: {
          id: base64URLToBuffer(challenge.userId),
          name: challenge.userName,
          displayName: challenge.userDisplayName,
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 }, // ES256
          { type: "public-key", alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          /*
           * 다른 기기에 등록할 때는 "cross-platform" 을 명시한다.
           *
           * 처음에는 비워 두면 브라우저가 알아서 QR 을 띄울 줄 알았는데 아니었다.
           * 크롬은 로컬 인증기가 있으면 그냥 그걸 쓴다. 맥에서 "다른 기기에 등록"
           * 을 눌렀더니 QR 없이 Touch ID 만 뜨고, 맥 자체에 패스키가 하나 더
           * 생겼다. 로컬 인증기를 쓰지 말라고 못박아야 폰/보안키 선택지가 나온다.
           */
          authenticatorAttachment: crossDevice
            ? ("cross-platform" as const)
            : ("platform" as const),
          userVerification: "required",
          // 로그인할 때 아이디를 묻지 않으려면 discoverable 이어야 한다.
          residentKey: "required",
        },
        timeout: challenge.timeout,
        attestation: "none",
      },
    })) as PublicKeyCredential | null;

    if (!credential) throw new Error("패스키 등록이 취소되었습니다.");

    const response = credential.response as AuthenticatorAttestationResponse;
    const res = await api.post<WebAuthnCredentialResponse>(
      "/webauthn/register",
      {
        credentialId: bufferToBase64URL(credential.rawId),
        publicKey: bufferToBase64URL(response.getPublicKey()!),
        attestationObject: bufferToBase64URL(response.attestationObject),
        clientDataJSON: bufferToBase64URL(response.clientDataJSON),
        transports: response.getTransports?.() ?? [],
        deviceName,
      }
    );
    return res.data;
  },

  /**
   * 패스키만으로 로그인하고 Firebase Custom Token 을 받는다.
   * 이 엔드포인트만 permitAll 이라 로그인 전에 부를 수 있다.
   */
  async login(): Promise<WebAuthnLoginResponse> {
    const credential = (await navigator.credentials.get({
      publicKey: {
        // 서버가 challenge 를 검증하지 않는 경로다. 값 자체는 쓰이지 않는다.
        challenge: new Uint8Array(32),
        rpId: resolveRpId(),
        timeout: 60000,
        userVerification: "required",
        // allowCredentials 를 비워 두면 등록된 패스키 중에서 고르게 된다.
      },
    })) as PublicKeyCredential | null;

    if (!credential) throw new Error("생체인증에 실패했습니다.");

    const response = credential.response as AuthenticatorAssertionResponse;
    const res = await api.post<WebAuthnLoginResponse>("/webauthn/login", {
      credentialId: bufferToBase64URL(credential.rawId),
      authenticatorData: bufferToBase64URL(response.authenticatorData),
      clientDataJSON: bufferToBase64URL(response.clientDataJSON),
      signature: bufferToBase64URL(response.signature),
      userHandle: response.userHandle
        ? bufferToBase64URL(response.userHandle)
        : null,
    });
    return res.data;
  },
};
