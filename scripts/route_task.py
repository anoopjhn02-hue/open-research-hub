"""Send a fixed public design task to local OmniRoute, without project or user data."""
import argparse
import json
import os
import re
import sys

import httpx

ENDPOINT = "http://127.0.0.1:20128/v1/chat/completions"
TASKS = {
    "viva": "Suggest two viva questions for a fictional classroom shade study. Focus on limitations and competing explanations.",
    "flashcards": "Propose three test cases for an offline two-column Anki Basic TSV exporter with evidence-linked cards. Include duplicate handling.",
    "citations": "List three edge cases for offline APA, IEEE and MLA journal article citation tests. Do not invent real papers.",
    "visuals": "Propose an original diagram brief and alt text for an offline research workflow: search, evidence, student review. Use no logos, personal data or performance claims.",
}


def route(task, model, client):
    if task not in TASKS or not re.fullmatch(r"[A-Za-z0-9._:/-]{1,120}", model):
        raise ValueError("Use a known task and a model alias.")
    key = os.environ.get("OMNIROUTE_API_KEY")
    headers = {"Authorization": "Bearer " + key} if key else {}
    result = {"task": task, "model": model, "status": "unavailable"}
    try:
        response = client.post(
            ENDPOINT, headers=headers, follow_redirects=False,
            json={"model": model, "stream": False, "max_tokens": 400,
                  "messages": [{"role": "user", "content": TASKS[task]}]},
        )
        result["http_status"] = response.status_code
        if not response.is_success:
            retry = response.headers.get("Retry-After", "")
            if retry.isdigit():
                result["retry_after_seconds"] = int(retry[:8])
            return result
        message = response.json()["choices"][0]["message"]["content"]
        if isinstance(message, str) and message.strip():
            result.update(status="review_required", suggestion=message.strip()[:4000])
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError):
        pass
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("task", choices=TASKS)
    parser.add_argument("--model", default="auto/best-coding")
    parser.add_argument("--send", action="store_true",
                        help="Allow the local router to forward this public prompt to its provider.")
    args = parser.parse_args()
    if not args.send:
        print(TASKS[args.task])
        return 0
    with httpx.Client(trust_env=False, timeout=45) as client:
        result = route(args.task, args.model, client)
    print(json.dumps(result, ensure_ascii=True))
    return 0 if result["status"] == "review_required" else 1


if __name__ == "__main__":
    sys.exit(main())
