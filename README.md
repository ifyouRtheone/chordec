# Chordec

和弦识别工具。上传 MP3 / WAV / MIDI 文件，自动分析全曲和弦走向、调性、级数，播放时沿时间轴实时展示当前和弦，并在钢琴键盘上高亮对应的音符。

## 快速开始

```bash
# 1. 后端 (需要 Python 3.11 用于 basic-pitch 模型)
cd backend
# 首次运行：创建 Python 3.11 虚拟环境并安装依赖
conda create -n chordec-py311 python=3.11 -y
conda activate chordec-py311
pip install -r requirements.txt
pip install basic-pitch
cd backend
start.bat
# 或手动：D:/anaconda/envs/chordec-py311/python.exe main.py

# 2. 前端
cd frontend
npm install
npm run dev
```

打开 `http://localhost:5173`，拖入音乐文件即可。

## 功能

- **和弦识别**：支持 17 种和弦类型（三和弦、七和弦、挂留、扩展等）
- **调性检测**：基于 Krumhansl-Schmuckler 心理声学模板自动识别大/小调
- **Roman numeral 级数**：每个和弦标注对应调性中的级数 (I, ii, V7...)
- **多音高检测**：Spotify basic-pitch CNN 模型做 polyphonic pitch detection
- **钢琴键盘**：完整 88 键 (A0-C8)，播放时实时高亮活跃音符，带有琴键按压下沉/回弹动画
- **和弦时间轴**：彩色和弦块 + 播放头联动，长歌曲自动横向滚动，播放头跟随
- **和弦分析面板**：显示当前和弦、活跃音高、全曲和弦列表，点击和弦行跳转到对应时间
- **配色主题**：4 套主题 (Amber Studio / Slate Night / Plum Velvet / Forest)，一键切换，自动记忆

## 项目结构

```
chordec/
├── backend/
│   ├── main.py                  # FastAPI 服务 (端口 8765)
│   ├── start.bat                # 用 Python 3.11 启动的批处理脚本
│   ├── requirements.txt
│   └── analyzer/
│       ├── chords.py            # 和弦模板库 + HMM Viterbi 解码
│       ├── key.py               # 调性检测 (Krumhansl-Schmuckler) + Roman numeral 映射
│       ├── audio.py             # 音频分析流水线 (chord + multi-pitch)
│       ├── midi.py              # MIDI 文件解析流水线
│       └── models.py            # 数据模型 (AnalysisResult, NoteSegment, KeyInfo)
└── frontend/
    └── src/
        ├── App.jsx
        ├── App.css
        ├── index.css
        ├── api.js
        ├── hooks/useAnalysis.js
        └── components/
            ├── FileUpload.jsx        # 拖拽上传
            ├── WaveformPlayer.jsx    # 播放控制 + 进度条
            ├── CurrentChord.jsx      # 当前和弦大字 + Roman numeral
            ├── ChordTimeline.jsx     # 和弦时间轴 + 播放头自动跟随
            ├── PianoKeyboard.jsx     # 钢琴键盘 (A0-C8, 88键) + 按压动画
            ├── DebugPanel.jsx        # 和弦分析面板 (当前和弦/音高/全曲和弦列表)
            └── ThemePicker.jsx       # 主题切换器 (4 套配色)
```

## 支持的和弦类型

| 类别 | 和弦 |
|---|---|
| 三和弦 | Major, Minor (m), Diminished (dim), Augmented (aug) |
| 七和弦 | 7, maj7, m7, dim7, m(maj7), m7b5, aug7, aug(maj7) |
| 挂留 | sus2, sus4, 7sus4 |
| 六和弦 | 6, m6 |
| 扩展 | add9, madd9 |
| 强力和弦 | 5 |

## API

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/analyze` | 上传文件 (multipart)，返回分析结果 |
| GET | `/api/result/{task_id}` | 获取已有分析结果 |
| GET | `/api/audio/{task_id}` | 获取上传的音频文件 |
| GET | `/api/midi/{task_id}` | 获取上传的 MIDI 文件 |
| GET | `/api/health` | 健康检查 |

分析结果 JSON 示例：
```json
{
  "duration": 170.5,
  "source_type": "audio",
  "key": { "root_name": "C", "mode": "major", "confidence": 0.899 },
  "chords": [
    { "start": 0.67, "end": 3.27, "label": "C", "roman": "I", "confidence": 1.383 },
    { "start": 5.46, "end": 7.08, "label": "F", "roman": "IV", "confidence": 1.410 }
  ],
  "notes": [
    { "start": 0.0, "end": 0.5, "pitches": [48, 55, 64] }
  ]
}
```

## 技术栈

- **和弦识别**: librosa chroma_cqt + HMM Viterbi 解码 (Circle of Fifths 转移矩阵)
- **多音高检测**: Spotify basic-pitch (TensorFlow CNN) 或 CQT + 迭代谐波剥离 (备用)
- **调性检测**: Krumhansl-Schmuckler 24-key profile correlation
- **后端**: FastAPI + uvicorn (Python 3.11)
- **前端**: React + Vite, 纯 CSS (OKLCH 色域, 4 套主题, 暗色 studio 风格)

## 工作原理

### 和弦识别
```
音频/MIDI → 12维 chroma 向量 × 时间帧
→ 与 204 个和弦模板 (17 品质 × 12 根音) 做 dot-product 匹配
→ HMM Viterbi 解码 (self-transition=4.0, IV/V transition=0.5)
→ 合并相邻相同标签 → 过滤短段 + 静音(N.C.) → 输出和弦序列
```

### 多音高检测 (basic-pitch)
```
音频 → Spotify basic-pitch CNN → note events (onset, offset, pitch, velocity)
→ 按时间边界合并 → NoteSegment[] → 钢琴键盘实时高亮
```

### 调性检测
```
全曲和弦 × 时长加权 → 12维音级分布
→ 与 24 个 Krumhansl-Schmuckler 模板做 Pearson 相关
→ 最高分的 (root, mode) 为全曲调性
→ 每个和弦标注 Roman numeral 级数
```

## 限制

- basic-pitch 需要 Python 3.11 + TensorFlow (~500MB)
- 如果 basic-pitch 不可用，自动回退到 CQT + 迭代谐波剥离算法
- MIDI 播放依赖浏览器 Web MIDI API，需在支持的浏览器中授权 MIDI 设备
- 不支持实时流式输入，仅文件分析模式
