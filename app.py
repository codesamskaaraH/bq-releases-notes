import urllib.request
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
import re
from datetime import datetime
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# Simple in-memory cache
cache = {
    "data": None,
    "last_fetched": None
}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def clean_date_to_iso(date_str):
    # Try parsing dates like "June 15, 2026"
    try:
        dt = datetime.strptime(date_str, "%B %d, %Y")
        return dt.strftime("%Y-%m-%d")
    except Exception:
        # Fallback to current date if parsing fails
        return datetime.now().strftime("%Y-%m-%d")

def generate_id(date_str, type_str, index):
    # Generate a URL-safe unique ID
    date_slug = re.sub(r'[^a-zA-Z0-9]', '-', date_str.lower())
    type_slug = re.sub(r'[^a-zA-Z0-9]', '-', type_str.lower())
    return f"{date_slug}-{type_slug}-{index}"

def parse_feed():
    try:
        # Fetch the XML feed
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        
        updates_list = []
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        global_index = 0
        for entry in root.findall('atom:entry', ns):
            date_str = entry.find('atom:title', ns).text
            updated_str = entry.find('atom:updated', ns).text
            
            link_elem = entry.find("atom:link[@rel='alternate']", ns)
            link = link_elem.attrib['href'] if link_elem is not None else "https://cloud.google.com/bigquery/docs/release-notes"
            
            content_elem = entry.find('atom:content', ns)
            content_html = content_elem.text if content_elem is not None else ""
            
            soup = BeautifulSoup(content_html, 'html.parser')
            
            current_type = "General"
            current_content_parts = []
            day_updates = []
            
            for child in soup.contents:
                if child.name in ['h3', 'h4', 'h2']:
                    if current_content_parts:
                        day_updates.append((current_type, current_content_parts))
                        current_content_parts = []
                    current_type = child.get_text().strip()
                else:
                    current_content_parts.append(child)
                    
            if current_content_parts:
                day_updates.append((current_type, current_content_parts))
                
            # Now build structured update dicts
            for i, (utype, parts) in enumerate(day_updates):
                html_content = "".join(str(p) for p in parts).strip()
                
                # Extract clean text for text_preview (used for Tweeting)
                part_soup = BeautifulSoup(html_content, 'html.parser')
                plain_text = part_soup.get_text(separator=' ').strip()
                plain_text = re.sub(r'\s+', ' ', plain_text) # clean spacing
                
                # Create a stable ID
                update_id = generate_id(date_str, utype, i)
                
                updates_list.append({
                    "id": update_id,
                    "date": date_str,
                    "date_iso": clean_date_to_iso(date_str),
                    "type": utype,
                    "content": html_content,
                    "text_preview": plain_text,
                    "link": link
                })
                global_index += 1
                
        return updates_list, None
    except Exception as e:
        return None, str(e)

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/notes")
def get_notes():
    force_refresh = request.args.get("refresh", "false").lower() == "true"
    
    if force_refresh or not cache["data"] or not cache["last_fetched"]:
        data, err = parse_feed()
        if err:
            # If fetch fails but we have cached data, return cache with a warning
            if cache["data"]:
                return jsonify({
                    "success": True,
                    "notes": cache["data"],
                    "warning": f"Could not refresh feed: {err}. Using cached data.",
                    "cached_at": cache["last_fetched"].isoformat() if cache["last_fetched"] else None
                })
            return jsonify({"success": False, "error": err}), 500
        
        cache["data"] = data
        cache["last_fetched"] = datetime.now()
        
    return jsonify({
        "success": True,
        "notes": cache["data"],
        "cached_at": cache["last_fetched"].isoformat()
    })

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5001)
