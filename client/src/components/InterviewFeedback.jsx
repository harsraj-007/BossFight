import ReactMarkdown from "react-markdown";

function InterviewFeedback({ feedback }) {
    if (!feedback) return null;

    // The Client-Side File Generator
    const downloadFeedback = () => {
        // 1. Create a raw data blob out of the AI's markdown text
        const blob = new Blob([feedback], { type: 'text/markdown' });
        
        // 2. Generate a temporary local URL for that blob
        const url = URL.createObjectURL(blob);
        
        // 3. Create an invisible anchor tag (<a>), attach the URL, and force a click
        const a = document.createElement('a');
        a.href = url;
        a.download = 'BossFight_Interview_Evaluation.md';
        document.body.appendChild(a);
        a.click();
        
        // 4. Clean up the DOM and memory to prevent memory leaks
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    return (
        <div style={{ marginTop: '40px', padding: '20px', borderTop: '2px solid #ddd' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2>📊 Interview Evaluation</h2>
                
                {/* The Download Button */}
                <button 
                    onClick={downloadFeedback} 
                    style={{ 
                        padding: '10px 20px', 
                        cursor: 'pointer', 
                        backgroundColor: '#28a745', 
                        color: 'white', 
                        border: 'none', 
                        borderRadius: '5px',
                        fontWeight: 'bold'
                    }}
                >
                    📥 Download Report
                </button>
            </div>

            <div style={{ backgroundColor: '#f9f9f9', padding: '20px', borderRadius: '8px', marginTop: '20px' }}>
                <ReactMarkdown>
                    {feedback}
                </ReactMarkdown>
            </div>
        </div>
    );
}

export default InterviewFeedback;