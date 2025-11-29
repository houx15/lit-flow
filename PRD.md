# 文献综述工作系统 PRD v2

## 一、产品概述

### 1.1 产品定位

一个面向研究者的本地文献综述工作系统。核心理念：**以编辑流为中心，用最少的概念完成文献阅读→结构构建→写作的全流程**。

### 1.2 设计原则

1. **极简概念**：只有四个核心对象——项目、文献、笔记、标签
2. **编辑优先**：所有操作都是文本编辑，不是点按钮填表单
3. **结构外显**：标签树始终可见，随时可改，打断后能快速恢复上下文
4. **低摩擦**：复制URL+写几句话，就是全部输入成本

### 1.3 核心概念

| 概念 | 说明 |
|------|------|
| 项目 | 一次文献综述任务，隔离不同研究主题 |
| 文献 | 一篇论文/文章，有URL和metadata |
| 笔记 | 挂在文献下的一条记录，可关联多个标签 |
| 标签 | 树状结构，代表argument框架，笔记通过标签组织 |

---

## 二、界面结构
参见 frontend 中的前端静态页面——这是已经修改、确认后的原型。但可能一些边界条件还没有考虑完善。

---

## 三、后端架构

### 3.1 技术选型

- **部署方案**：CloudFare Serverless部署——后端需要按照handler的方式来写
- **Web框架**：FastAPI
- **数据库**：MongoDB
- **外部服务**：Crossref API（metadata获取）、OpenAI兼容API（AI功能）

### 3.2 项目结构

```
backend/
├── main.py                 # FastAPI入口
├── config.py               # 配置管理（含AI配置）
├── database.py             # MongoDB连接
├── models/
│   ├── project.py
│   ├── article.py
│   ├── note.py
│   └── tag.py
├── routers/
│   ├── projects.py
│   ├── articles.py
│   ├── notes.py
│   ├── tags.py
│   ├── ai.py               # AI相关接口
│   └── settings.py         # 设置相关接口
├── services/
│   ├── metadata_fetcher.py
│   ├── tag_parser.py       # 解析markdown标签树
│   └── ai_service.py
└── utils/
    └── crossref.py
```

### 3.3 数据库设计

#### Collection: `projects`

```javascript
{
  _id: ObjectId,
  name: String,
  description: String,
  created_at: DateTime,
  updated_at: DateTime
}
```

#### Collection: `tags`

使用 Nested Set 模型：

```javascript
{
  _id: ObjectId,
  project_id: ObjectId,
  name: String,
  lft: Integer,              // 左值
  rgt: Integer,              // 右值
  depth: Integer,            // 深度
  created_at: DateTime
}

// 索引
{ project_id: 1, lft: 1 }
{ project_id: 1, name: 1 }
```

#### Collection: `articles`

```javascript
{
  _id: ObjectId,
  project_id: ObjectId,
  url: String,
  title: String,
  authors: [String],
  year: Integer,
  journal: String,
  doi: String,
  created_at: DateTime,
  updated_at: DateTime
}

// 索引
{ project_id: 1, created_at: -1 }
```

#### Collection: `notes`

```javascript
{
  _id: ObjectId,
  project_id: ObjectId,
  article_id: ObjectId,
  content: String,
  tag_ids: [ObjectId],
  order: Integer,            // 在文献内的顺序
  created_at: DateTime,
  updated_at: DateTime
}

// 索引
{ article_id: 1, order: 1 }
{ tag_ids: 1 }
{ project_id: 1, tag_ids: 1 }
```

#### Collection: `writings`

```javascript
{
  _id: ObjectId,
  project_id: ObjectId,
  title: String,
  content: String,           // Markdown内容
  created_at: DateTime,
  updated_at: DateTime
}

// 索引
{ project_id: 1 }
```

#### Collection: `settings`

```javascript
{
  _id: ObjectId,
  key: String,               // 如 "ai_config"
  value: Object              // 如 { base_url, api_key, model }
}

// 索引
{ key: 1 }
```

---

### 3.4 API设计

#### 3.4.1 项目

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/projects` | 获取项目列表 |
| POST | `/api/projects` | 创建项目 |
| GET | `/api/projects/{id}` | 获取项目详情 |
| PUT | `/api/projects/{id}` | 更新项目 |
| DELETE | `/api/projects/{id}` | 删除项目 |

#### 3.4.2 标签

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/projects/{pid}/tags` | 获取标签树（返回markdown格式） |
| PUT | `/api/projects/{pid}/tags` | 整体更新标签树（接收markdown） |

**整体更新标签树**：

请求体：
```json
{
  "markdown": "- Gender\n  - Content\n  - Behavior\n- Platform"
}
```

响应：
```json
{
  "success": true,
  "warnings": [
    { "tag": "Old Tag", "note_count": 3, "message": "该标签已删除，3条笔记将变为未分类" }
  ]
}
```

#### 3.4.3 文献

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/projects/{pid}/articles` | 获取文献列表（含笔记） |
| POST | `/api/projects/{pid}/articles` | 创建文献（含笔记解析） |
| GET | `/api/articles/{id}` | 获取单篇文献详情 |
| PUT | `/api/articles/{id}` | 更新文献（含笔记重新解析） |
| DELETE | `/api/articles/{id}` | 删除文献 |
| POST | `/api/metadata/fetch` | 根据URL获取metadata |

**创建/更新文献请求体**：

```json
{
  "url": "https://...",
  "title": "Article Title",
  "authors": ["Author1", "Author2"],
  "year": 2023,
  "journal": "Journal Name",
  "notes_raw": "第一条笔记内容\n> Gender, Content\n---\n第二条笔记\n> Platform"
}
```

后端解析 `notes_raw`：
1. 按 `---` 分割成多条笔记
2. 每条笔记提取 `> tag1, tag2` 行作为标签
3. 标签名匹配到 tag_id，不存在的标签标记warning
4. 创建/更新 notes 记录

响应：
```json
{
  "article": { ... },
  "notes": [ ... ],
  "warnings": [
    { "note_index": 2, "unknown_tags": ["Nonexistent Tag"] }
  ]
}
```

#### 3.4.4 笔记

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/projects/{pid}/notes` | 获取所有笔记 |
| GET | `/api/projects/{pid}/notes?tag_id=xxx` | 按标签筛选笔记 |
| PUT | `/api/notes/{id}/tags` | 更新笔记的标签 |

**按标签获取笔记响应**（含文献信息，用于写作模式）：
```json
{
  "notes": [
    {
      "_id": "...",
      "content": "笔记内容",
      "tag_ids": ["..."],
      "article": {
        "_id": "...",
        "title": "Article Title",
        "authors": ["Author1"],
        "year": 2023
      }
    }
  ]
}
```

**获取按标签树组织的笔记**（写作模式用）：

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/projects/{pid}/notes/by-tags` | 返回按标签树结构组织的笔记 |

响应：
```json
{
  "tree": [
    {
      "tag": { "_id": "...", "name": "Gender", "depth": 0 },
      "notes": [ ... ],
      "children": [
        {
          "tag": { "_id": "...", "name": "Content", "depth": 1 },
          "notes": [ ... ],
          "children": []
        }
      ]
    }
  ],
  "uncategorized": [ ... ]
}
```

#### 3.4.5 写作

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/projects/{pid}/writing` | 获取写作内容 |
| PUT | `/api/projects/{pid}/writing` | 保存写作内容 |

请求/响应体：
```json
{
  "title": "Literature Review Draft",
  "content": "## Introduction\n\n..."
}
```

#### 3.4.6 AI

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/ai/polish` | AI润色文本 |

请求体：
```json
{
  "text": "需要润色的文本...",
  "instruction": "polish"  // 或 "expand", "summarize" 等
}
```

响应：
```json
{
  "result": "润色后的文本..."
}
```

#### 3.4.7 设置

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/settings` | 获取所有设置 |
| PUT | `/api/settings/ai` | 更新AI配置 |

AI配置请求体：
```json
{
  "base_url": "https://api.openai.com/v1",
  "api_key": "sk-xxx",
  "model": "gpt-4o"
}
```

---

### 3.5 核心服务

#### 3.5.1 标签树解析器

```python
# services/tag_parser.py

class TagParser:
    """
    解析markdown格式的标签树，转换为nested set结构
    """
    
    def parse_markdown(self, markdown: str) -> list[dict]:
        """
        输入：
        - Gender
          - Content
          - Behavior
        - Platform
        
        输出：
        [
          { name: "Gender", lft: 1, rgt: 6, depth: 0 },
          { name: "Content", lft: 2, rgt: 3, depth: 1 },
          { name: "Behavior", lft: 4, rgt: 5, depth: 1 },
          { name: "Platform", lft: 7, rgt: 8, depth: 0 },
        ]
        """
        pass
    
    def to_markdown(self, tags: list[dict]) -> str:
        """
        将nested set结构转回markdown
        """
        pass
```

#### 3.5.2 笔记解析器

```python
# services/note_parser.py

class NoteParser:
    """
    解析文献编辑区的笔记原文
    """
    
    def parse(self, notes_raw: str, tag_map: dict[str, ObjectId]) -> list[dict]:
        """
        输入：
        "笔记1内容\n> Tag1, Tag2\n---\n笔记2内容\n> Tag3"
        
        输出：
        [
          { content: "笔记1内容", tag_ids: [id1, id2], unknown_tags: [] },
          { content: "笔记2内容", tag_ids: [id3], unknown_tags: [] },
        ]
        """
        pass
    
    def to_raw(self, notes: list[dict], tag_map: dict[ObjectId, str]) -> str:
        """
        将笔记列表转回编辑格式
        """
        pass
```

#### 3.5.3 Metadata获取

```python
# services/metadata_fetcher.py

class MetadataFetcher:
    """
    从URL获取文献metadata
    优先级：DOI → Crossref → arXiv → SSRN → 空
    """
    
    async def fetch(self, url: str) -> dict:
        doi = self._extract_doi(url)
        if doi:
            return await self._fetch_crossref(doi)
        
        if "arxiv.org" in url:
            return await self._fetch_arxiv(url)
        
        # ... 其他来源
        
        return {}
```

---

## 四、前端技术方案

### 4.1 技术选型

- **框架**：Vue 3 + TypeScript
- **构建**：Vite
- **UI组件**：无框架依赖，手写组件保持极简
- **状态管理**：Pinia
- **Markdown编辑**：CodeMirror 6
- **HTTP**：Axios

### 4.2 目录结构

```
frontend/
├── index.html
├── vite.config.ts
├── src/
│   ├── main.ts
│   ├── App.vue
│   ├── api/                    # API调用
│   │   ├── projects.ts
│   │   ├── articles.ts
│   │   ├── notes.ts
│   │   ├── tags.ts
│   │   └── ai.ts
│   ├── stores/                 # Pinia stores
│   │   ├── project.ts
│   │   ├── tags.ts
│   │   └── settings.ts
│   ├── components/
│   │   ├── TagTreeEditor.vue   # 左侧标签树编辑器
│   │   ├── ArticleBlock.vue    # 文献block（展示+编辑）
│   │   ├── NoteCard.vue        # 笔记卡片
│   │   ├── TagSelector.vue     # 标签选择器弹窗
│   │   ├── WritingPane.vue     # 写作区
│   │   └── SettingsModal.vue   # 设置弹窗
│   ├── views/
│   │   ├── ProjectList.vue     # 项目列表页
│   │   └── Workspace.vue       # 主工作区（含阅读/写作模式）
│   └── styles/
│       └── main.css
```

### 4.3 核心组件说明

**TagTreeEditor.vue**
- 基于CodeMirror的markdown编辑器
- 只支持无序列表语法
- 底部「保存结构」按钮
- 非编辑状态下，标签可点击触发筛选

**ArticleBlock.vue**
- 两种状态：展示 / 编辑
- 编辑状态下，笔记区是纯文本textarea
- 展示状态下，笔记是独立卡片，各自可编辑标签

**NoteCard.vue**
- 显示笔记内容 + 来源 + 标签
- 「编辑标签」按钮弹出TagSelector

**WritingPane.vue**
- 基于CodeMirror的markdown编辑器
- 支持从左侧拖拽笔记插入引用
- AI Polish按钮


---

## 五、已实现的前端功能增强

> **注意**: 以下功能已在前端原型中实现,后端实现时需要配套支持。详细文档见 `IMPLEMENTED_FEATURES.md`

### 5.1 模态框系统
- 替代浏览器原生 alert/confirm/prompt
- 统一设计风格的弹窗组件:AlertDialog、ConfirmDialog、PromptDialog
- 支持图标、颜色编码、动画效果

### 5.2 标签管理增强
- **取消编辑**: 标签编辑器增加取消按钮,可放弃修改
- **冲突检测**: 删除标签前检查是否被笔记使用
- **冲突解决**:
  - 选项1: "删除所有标签" - 自动从所有笔记中移除该标签
  - 选项2: "取消并修改" - 返回编辑模式手动调整
- **未保存提示**: 编辑时显示 "Unsaved" 标识

### 5.3 文献验证
- **必填字段**: Title 和 URL 为必填项
- **保存前验证**: 缺少必填字段时弹窗提示,阻止保存
- **友好提示**: 明确告知缺少哪个字段

### 5.4 批量处理功能
- **批量模式**: 点击 "Batch Process" 按钮进入批量模式
- **笔记选择**: 笔记卡片显示复选框,可多选
- **批量添加标签**:
  - 顶部工具栏显示已选笔记数量
  - 下拉选择要添加的标签
  - 一键为所有选中笔记添加标签
- **验证**: 未选笔记或未选标签时提示
- **成功反馈**: 显示 "成功为 X 条笔记添加标签 'TagName'"

### 5.5 笔记级过滤
- **过滤粒度**: 点击标签时,只显示包含该标签的笔记(而非整篇文献)
- **上下文保留**: 文献标题仍显示,但只展示匹配的笔记
- **动态更新**: 过滤结果实时更新

### 5.6 写作模式保存反馈
- **保存状态提示**: 保存成功显示绿色 "✓ Saved",失败显示红色 "✗ Save failed"
- **自动隐藏**: 2秒后自动消失
- **动画效果**: 从右侧滑入

### 5.7 新文献流程优化
- **自动编辑模式**: 新建文献默认进入编辑模式
- **保存后退出**: 保存成功后自动退出编辑模式
- **取消清理**: 取消未保存的新文献时从列表移除
- **空标签修复**: 修复保存时创建空标签的bug

### 5.8 过滤行为修复
- **模式保持**: 关闭标签过滤时不再自动切换到编辑模式
- **一致性**: 筛选操作保持在阅读模式

### 5.9 UI/UX 改进
- **欢迎屏**: 首次使用显示 "Create Your First Project" 引导页
- **设置简化**: 移除未实现的导入/导出功能
- **项目创建**: 下拉菜单中的 "创建新项目" 功能可用

---

## 六、后端配套需求

基于前端已实现功能,后端需要支持:

### 6.1 批量操作 API
```
POST /api/notes/batch-update-tags
{
  "note_ids": ["id1", "id2", ...],
  "tag_id": "tag_id_to_add"
}
```

### 6.2 笔记级过滤 API
```
GET /api/projects/{pid}/articles?tag_id=xxx&filter_level=note
```
返回:
```json
{
  "articles": [
    {
      "_id": "...",
      "title": "...",
      "notes": [/* 仅包含匹配标签的笔记 */]
    }
  ]
}
```

### 6.3 标签冲突检测 API
```
POST /api/projects/{pid}/tags/check-conflicts
{
  "markdown": "新的标签树结构"
}
```
返回:
```json
{
  "conflicts": [
    {
      "tag_name": "Gender",
      "note_count": 5,
      "article_titles": ["Article 1", "Article 2"]
    }
  ]
}
```

### 6.4 批量删除标签关联
```
POST /api/tags/{tag_id}/remove-from-notes
{
  "force": true  // 强制从所有笔记中移除
}
```

---

## 七、附录

### 6.1 笔记编辑语法示例

```
这篇文章提出了一个重要观点：社交媒体上的性别差异不仅体现在内容偏好上，
还体现在互动模式上。女性用户更倾向于发布和互动娱乐内容，
而男性用户更关注新闻和时事。
> Gender Differences, Content Preferences

---

作者使用了大规模数据分析，样本量达到100万用户，
时间跨度为2019-2022年。
> Methodology

---

一个有趣的发现是，这种差异在不同年龄段有显著变化。
年轻用户的性别差异较小。
```

解析后：
- 笔记1：内容（第一段），标签（Gender Differences, Content Preferences）
- 笔记2：内容（第二段），标签（Methodology）
- 笔记3：内容（第三段），标签（无）

### 6.2 Nested Set操作参考

**查询某标签下所有笔记**（含子标签）：
```javascript
// 先获取标签的lft和rgt
tag = db.tags.findOne({ _id: tagId })

// 获取所有子标签id
childTags = db.tags.find({
  project_id: projectId,
  lft: { $gte: tag.lft },
  rgt: { $lte: tag.rgt }
}).map(t => t._id)

// 获取笔记
notes = db.notes.find({
  tag_ids: { $in: childTags }
})
```

**整体更新标签树**：
1. 解析新的markdown结构
2. 对比旧结构，找出：新增、删除、重命名的标签
3. 被删除的标签：更新相关笔记的tag_ids（移除该标签）
4. 重命名的标签：直接更新name字段
5. 删除旧标签记录，插入新标签记录