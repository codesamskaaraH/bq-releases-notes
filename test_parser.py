import urllib.request
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
import json

def parse_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    xml_data = urllib.request.urlopen(url).read()
    root = ET.fromstring(xml_data)
    
    entries = []
    
    # Atom namespace
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    for entry in root.findall('atom:entry', ns):
        title = entry.find('atom:title', ns).text # Date
        updated = entry.find('atom:updated', ns).text
        link_elem = entry.find("atom:link[@rel='alternate']", ns)
        link = link_elem.attrib['href'] if link_elem is not None else ""
        content_elem = entry.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ""
        
        soup = BeautifulSoup(content_html, 'html.parser')
        
        current_type = "General"
        current_content_parts = []
        updates = []
        
        # Traverse child nodes of the content
        for child in soup.contents:
            if child.name in ['h3', 'h4', 'h2']:
                # If we have accumulated content for a previous type, save it
                if current_content_parts:
                    updates.append({
                        "type": current_type,
                        "content": "".join(str(c) for c in current_content_parts).strip()
                    })
                    current_content_parts = []
                current_type = child.get_text().strip()
            else:
                current_content_parts.append(child)
                
        # Append the last update
        if current_content_parts:
            updates.append({
                "type": current_type,
                "content": "".join(str(c) for c in current_content_parts).strip()
            })
            
        entries.append({
            "date": title,
            "updated": updated,
            "link": link,
            "updates": updates
        })
        
    return entries

if __name__ == "__main__":
    notes = parse_notes()
    print(f"Parsed {len(notes)} days of release notes.")
    if notes:
        print("\nFirst day's updates:")
        print(f"Date: {notes[0]['date']}")
        print(f"Link: {notes[0]['link']}")
        for u in notes[0]['updates']:
            print(f"  - Type: {u['type']}")
            print(f"    Content: {u['content'][:150]}...")
            
        print("\nSecond day's updates:")
        print(f"Date: {notes[1]['date']}")
        for u in notes[1]['updates']:
            print(f"  - Type: {u['type']}")
            print(f"    Content: {u['content'][:150]}...")
