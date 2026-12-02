# 叠翎PDF · PlumeFoldPDF for Android

离线本地 PDF 整理、拆分、合并与压缩工具。所有文档解析与渲染均在本地 WebView + WASM 引擎中完成，不申请联网或全盘存储权限，原件保持只读。

## 主要功能

- **页面工作台**
  - 导入多份 PDF 与常见图片（JPEG、PNG、BMP、WebP、多帧 TIFF），或新建空白页。
  - 支持 2 列 / 3 列视图切换、非连续多选、按页码/奇偶页/反选、跨页长按或手柄拖拽重排（带悬浮预览与平滑动画）、精确移位、旋转、复制、等量替换、删除、撤销与重做。
  - 点击「几份来源 · 几页」或「管理来源」按钮，可在纵向文件列表中调整整份文件顺序或移除来源文件及其全部页面。
  - 工作区自动保存在本机草稿库；支持「页面工具」一键清空工作台。
- **页面细看（放大预览）**
  - 点击页面右下角放大镜，支持双击 3 倍放大与双指 1–8 倍无级缩放，按可视区域高清重绘。
  - 放大状态下按系统返回键可平滑缩回整页，再次返回关闭预览。
- **页面工具**
  - 正背面交叉合并（支持背面倒序）、可视四边裁剪、自定分割线、纸张尺寸与方向调整、多页合一（N-up）、单页分格。
- **导出与压缩**
  - 支持导出全部、已选或指定页码范围；提取选中页导出保存后，范围自动复位为「全部页面」。
  - 支持合并为一份 PDF，或按固定页数、页码范围、切点、书签层级、实际文件大小分册保存为 ZIP。
  - 提供无损、高清（300 ppi）、均衡（150 ppi）、小文件（96 ppi）及自定义五档压缩，以及深度清理、字体子集化、元数据清理、线性化、结构修复、仅保留可见画面与打开密码保护。
  - 保存后自动调起系统默认关联程序打开输出文件。
- **系统适配**
  - 适配系统状态栏与导航栏安全区域，不遮挡内容。
  - 支持 Android 12+ 系统动态取色（Material You）及深浅色模式即时切换。
  - 主界面连续两次按返回键退出。

## 四档压缩参考

| 档位 | 照片触发阈值 | 目标分辨率 | JPEG 质量 |
| --- | ---: | ---: | ---: |
| 无损 | 不重采样 | 原始像素 | 不重编码 |
| 高清 | 450 ppi | 300 ppi | 90 |
| 均衡 | 225 ppi | 150 ppi | 78 |
| 小文件 | 144 ppi | 96 ppi | 60 |

## 工程结构

- `app/src/main/java/me/marukon/plumefoldpdf/MainActivity.java`：WebView 容器、系统栏安全区域适配、Android 12+ 动态取色桥接、文件选择/保存及自动打开输出。
- `app/src/main/java/me/marukon/plumefoldpdf/IncomingFiles.java`：接收系统分享与「打开方式」传入的 `content://` 文件流。
- `app/src/main/assets/`：前端界面与本地 Worker（集成 MuPDF.js 与 qpdf WASM）。
- `tests/`：引擎与布局测试。

## 构建与测试

```bash
# 运行引擎单元测试（Node 22+）
npm test

# 构建调试版 APK
./gradlew :app:assembleDebug
```

## GitHub Actions

- **CI**（`.github/workflows/ci.yml`）：在推送或 PR 时自动运行单元测试与 Debug APK 构建。
- **Release**（`.github/workflows/release.yml`）：在 GitHub Actions 中手动触发（`Run workflow`），使用仓库 Secrets 中的签名配置构建正式签名 Release APK 并发布 GitHub Release。

## 许可与致谢

第三方依赖与授权说明见 [THIRD_PARTY.md](THIRD_PARTY.md)。
