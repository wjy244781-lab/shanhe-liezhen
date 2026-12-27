# 山河列阵 · 安卓安装与维护

## 安装

从[项目发行页](https://github.com/wjy244781-lab/shanhe-liezhen/releases/latest)下载文件名以 `shanhe-liezhen-v` 开头、扩展名为 `.apk` 的文件。私有项目需要先登录获授权的 GitHub 账号。APK 已签名，可以直接安装，不需要解压或另装 Node.js。

建议使用较新的 Android System WebView 或 Chrome。最低要求为 Android 8.0 和 WebView 110，目标系统为 Android 16。若弹出网页组件过旧提示，请更新系统组件。安卓系统会显示安装来源和权限，确认文件来自本项目后再安装。当前包只申请联网权限。

## 游玩与迁移

- **单人**　所有本地场景、音乐、字体和规则均已装入 APK，首次启动可以断网。点「单人征战」即可进入。下次点击「继续征战」。
- **联机**　点「联机征战」，可使用同一台游戏服务器上的网页账号。安卓连接使用 HTTPS，收到邀请后可输入八位码。网页从原 HTTP 地址进入，双方可以同局。不同终端各自登录，勿复用其他服务的密码。
- **五星登场**　在「武将 → 图鉴」任选一位五星，点击「登场」即可预览。五星招募自动播放，十连可按系统返回键直接查看汇总。需要支持 WebGL 2 的系统组件，低性能设备会降低动作中的渲染分辨率。关闭动态效果可查看定格。
- **立体试穿**　在五星武将的「衣装」中点「立体试穿」，点左上方衣装名换装。第一次按返回键可收起选择框，再按一次回到衣装页。穿戴后，重复招募该武将会显示已经选定的衣装。
- **保存留影**　在图鉴中选择五星并点「登场」，或从「衣装」直接进入立体试穿。定格后点「留影」，选动作、拉动时间、拖动转身、调节远近和高低，左右箭头可换背景。点相机按钮后在系统文件选择器中选位置并确认。安卓保存 JPEG，长边最多 1920 像素。可用系统返回键退出取景，取消保存不会改变进度。只会写入你亲自选择的文件，无需授予相册或整机存储权限。
- **手势**　支持横竖屏切换。系统返回键可收起面板，地图上会询问是否返回标题。标题页的返回键将游戏送到后台。
- **从浏览器迁入**　在网页「设置 → 导出存档」取得 JSON 文件。传到手机后，在游戏标题页「征战存档」选择空卷，点「导入此卷」。选择有进度的一卷时会要求确认替换。
- **从安卓迁出**　点「设置 → 导出存档」，在系统选择器指定保存位置。网页版可以再从「征战存档」导入。大小限制为 8 MB，仅限单人。联机进度保存在服务器。
- **升级**　请保留当前应用，直接安装同一签名的新包。建议先逐卷导出重要存档。卸载或清理应用数据会移除单人存档。不要用调试版替换正式包。

## 发行文件核对

包名为 `com.shanhe.liezhen`。正式签名证书的 SHA-256 在 [RELEASE_CERT_SHA256](../android/RELEASE_CERT_SHA256)。每个安装包有独立的 .sha256 文件。在下载目录中将下列文件名改为实际版本。

```sh
sha256sum -c shanhe-liezhen-v3.0.0.apk.sha256
apksigner verify --verbose --print-certs shanhe-liezhen-v3.0.0.apk
```

## 从源代码构建

需要 Node.js 22.14 以上、JDK 21、Android SDK Platform 36、Build Tools 36.0.0、zip 和 unzip，脚本在 Linux 下验证。将 ANDROID_HOME 或 ANDROID_SDK_ROOT 指向 SDK，也可放在项目的 .local/android/sdk。程序使用 SDK 中的 aapt2、D8、zipalign 及 apksigner。构建签名前核对应用 ID、版本、权限和资源。工具使用见 [Android 对齐说明](https://developer.android.com/tools/zipalign)和[签名说明](https://developer.android.com/tools/apksigner)。

```sh
npm ci
npm run check
npm run android
npm run test:apk
```

维护已有的发行版时需要使用原有的签名目录，默认在 `.local/keys/android`，也可以设置 SHANHE_SIGNING_DIR。目录内为 release.p12 和 release.pass，应保存在受限位置，另做加密备份。私钥和密码不在仓库内。发布构建会与已记录的证书指纹比对。

首次建立独立的签名身份才运行 `npm run android:key`，该命令拒绝覆盖已有文件。独立发行方须更换包名、服务器配置及证书，不能用其他签名覆盖现有应用。测试用包采用独立的包名和密钥。

## 安卓联机

APK 使用内置资源和服务器 API。应用只对指定游戏 IP 使用内置公开信任证书，不向系统写入证书，不忽略 TLS 错误。无需在手机上安装 CA。网页地址仍为普通 HTTP，安卓专用的私有证书对浏览器不生效。请通过 APK 进行需要保护的登录操作。信任范围见 [Android 网络安全配置](https://developer.android.com/privacy-and-security/security-config)。

在启用同端口 TLS 的游戏服务器上设置 GAME_TLS_CERT 和 GAME_TLS_KEY，值分别为服务端证书和配对私钥路径。服务端证书须由此 APK 信任的 CA 签发，SAN 覆盖服务 IP。双端共用同一套账号、地图、事件和战局数据库，HTTPS 与 HTTP 的登录会话分别存放。服务器私钥仅供服务器使用。续签时保留原 CA，切换 CA 前需要先安排客户端更新。

## 专用测试包

`npm run android:qa` 生成 `com.shanhe.liezhen.qa`，只访问模拟器映射的本机测试地址。该包有调试开关和独立测试证书，仅在本机调试用。正式包关闭调试。先以 `npm run android:lab` 启动本地服务，再在另一终端使用已启动的独立模拟器。

```sh
export ANDROID_SERIAL=emulator-5554
version=$(node -p 'require("./package.json").version')
adb install -r ".local/android/shanhe-liezhen-v${version}-qa.apk"
adb shell am start -S -W -n com.shanhe.liezhen.qa/com.shanhe.liezhen.GameActivity
pid=$(adb shell pidof com.shanhe.liezhen.qa | tr -d '\r')
adb forward tcp:19431 "localabstract:webview_devtools_remote_$pid"
npm run test:android
npm run test:android:entrance
adb forward --remove tcp:19431
```

需要把示例中的模拟器序列号换成本次启动的设备，首次安装后点掉系统全屏提示。测试只接受 QA 包的调试端口和测试地址，使用新建的临时账号验证注册、跨端约战、开战、十连及重进。演出检查会重新建立 QA 包内的临时单人存档，核对真实绘制、转近景、重播、十连多五星与重进。
