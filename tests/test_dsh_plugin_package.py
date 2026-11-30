import json
import shutil
import subprocess
from pathlib import Path

import yaml


ROOT = Path(__file__).resolve().parents[1]
PLUGIN = ROOT / "src" / "nano_banana" / "dsh"


def test_dsh_bundle_manifest_and_patch_are_installable():
    manifest = json.loads((PLUGIN / "package.json").read_text(encoding="utf-8"))
    assert manifest["name"] == "dsh-nano-banana-plugin"
    assert manifest["main"] == "index.js"
    assert manifest["dsh"]["bundle"]["patch"] == "./cordis.patch.yml"
    assert set(manifest["files"]) == {
        "index.js",
        "client.js",
        "locale/",
        "prompt-schema.json",
        "cordis.patch.yml",
        "README.md",
    }
    locale_export = manifest["exports"]["./locale/*.json"]
    for language, title in (("en", "Image Prompt Studio"), ("zh-CN", "结构化生图工作室")):
        locale = json.loads((PLUGIN / locale_export.replace("*", language)).read_text(encoding="utf-8"))
        assert locale["meta"]["title"] == title

    patch = yaml.safe_load((PLUGIN / "cordis.patch.yml").read_text(encoding="utf-8"))
    assert patch == [{"insert": [{"id": "nano-banana-prompt", "name": "dsh-nano-banana-plugin"}]}]


def test_dsh_prompt_plugin_uses_native_image_generation_path():
    source = (PLUGIN / "index.js").read_text(encoding="utf-8")
    assert "systemPrompt.context" in source
    assert "image_prompt_studio_prepare_prompt" in source
    assert "generate_image" in source
    assert "fetch(" in source
    assert "export const Config" in source
    assert "role('credential-ref')" in source
    assert "ctx.attachments.saveImage" in source
    assert "dsh-image-gen" not in source


def test_dsh_prompt_schema_matches_python_schema_source():
    plugin_schema = json.loads((PLUGIN / "prompt-schema.json").read_text(encoding="utf-8"))
    python_schema = yaml.safe_load(
        (ROOT / "src" / "nano_banana" / "core" / "prompt" / "schema.yaml").read_text(encoding="utf-8")
    )
    assert plugin_schema == python_schema


def test_dsh_plugin_entry_is_valid_javascript():
    node = shutil.which("node")
    if node is None:
        return
    result = subprocess.run(
        [node, "--check", str(PLUGIN / "index.js")],
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    subprocess.run([node, "--check", str(PLUGIN / "client.js")], check=True, capture_output=True, text=True)
